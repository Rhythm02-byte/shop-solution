import "server-only";

import { NextResponse } from "next/server";
import { invoiceOrderBodySchema } from "../../schemas/invoice.schema";
import type { AccountingResult } from "../../types/invoice";
import {
  getInvoice,
  invoiceOrder,
  listInvoices,
  resetAccounting,
} from "../services/invoices";
import { getInvoicePdf } from "../services/invoice-pdf";
import {
  getInvoiceCommission,
  listSellerCommissions,
} from "../services/commissions";
import {
  approvePayment,
  listPaymentsToApprove,
  rejectPayment,
} from "../services/payments";
import { checkAccountingStaff, type AccountingPermission } from "../session";

// /api/v1/accounting/... (contract: src/features/accounting/contract/openapi.yaml 2.3.0)
//   success: { "data": ... }
//   error:   { "error": { "code", "message", "fieldErrors"? } }  (the shared envelope)
// Storefront saves orders with a PENDING payment; Accounting staff approve them here or in
// the invoice workspace.

const NO_STORE = { "Cache-Control": "no-store" };

const ACCESS = {
  401: ["UNAUTHENTICATED", "Sign in with the shared shop login."],
  403: [
    "FORBIDDEN",
    "This account lacks the invoice permission (accountant role).",
  ],
  503: ["IDENTITY_UNAVAILABLE", "The login cannot be checked right now."],
} as const;

function fail(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
) {
  return NextResponse.json(
    { error: { code, message, ...(fieldErrors && { fieldErrors }) } },
    { status, headers: NO_STORE },
  );
}

function respond<T>(result: AccountingResult<T>, successStatus = 200) {
  if (result.ok)
    return NextResponse.json(
      { data: result.data },
      { status: successStatus, headers: NO_STORE },
    );
  return fail(result.status, result.code, result.message, result.fieldErrors);
}

async function asStaff(
  request: Request,
  permission: AccountingPermission,
  run: () => Promise<Response>,
) {
  const access = await checkAccountingStaff(request.headers, permission);
  if (!access.ok) {
    const [code, message] = ACCESS[access.status];
    return fail(access.status, code, message);
  }
  return run();
}

// GET /api/v1/accounting/invoices?orderId=&customerId=&paymentStatus=
export function listInvoicesHandler(request: Request) {
  return asStaff(request, "invoices:read", async () => {
    const params = new URL(request.url).searchParams;
    const filter = Object.fromEntries(
      ["orderId", "customerId", "paymentStatus"]
        .map((key) => [key, params.get(key)] as const)
        .filter(([, value]) => value !== null && value !== ""),
    );
    return respond(await listInvoices(filter));
  });
}

// POST /api/v1/accounting/invoices   body: { "orderId": "O-123456" }
export function createInvoiceHandler(request: Request) {
  return asStaff(request, "invoices:write", async () => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail(422, "VALIDATION_ERROR", "The body is not valid JSON.");
    }
    const parsed = invoiceOrderBodySchema.safeParse(body);
    if (!parsed.success)
      return fail(
        422,
        "VALIDATION_ERROR",
        'Send { "orderId": "<the order ID>" }.',
      );
    const result = await invoiceOrder(parsed.data.orderId);
    if (!result.ok) return respond(result);
    return NextResponse.json(
      { data: result.data.invoice },
      { status: result.data.created ? 201 : 200, headers: NO_STORE },
    );
  });
}

type IdContext = { params: Promise<{ invoiceId: string }> };

// GET /api/v1/accounting/invoices/{invoiceId}   (the invoice number, e.g. INV-123456)
export function getInvoiceHandler(request: Request, context: IdContext) {
  return asStaff(request, "invoices:read", async () => {
    const { invoiceId } = await context.params;
    let id = invoiceId;
    try {
      id = decodeURIComponent(invoiceId);
    } catch {
      // malformed escape: the number check in getInvoice answers 422
    }
    return respond(await getInvoice(id));
  });
}

// GET /api/v1/accounting/invoices/{invoiceId}/pdf   the invoice as a PDF download.
// Customers get theirs through Storefront (getInvoicePdfForOrder), not this route.
export function getInvoicePdfHandler(request: Request, context: IdContext) {
  return asStaff(request, "invoices:read", async () => {
    const { invoiceId } = await context.params;
    let id = invoiceId;
    try {
      id = decodeURIComponent(invoiceId);
    } catch {
      // malformed escape: the number check in getInvoicePdf answers 422
    }
    const result = await getInvoicePdf(id);
    if (!result.ok) return respond(result);
    return new Response(result.data.bytes, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": result.data.contentType,
        "Content-Disposition": `attachment; filename="${result.data.fileName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

// GET /api/v1/accounting/invoices/{invoiceId}/commission   Marketplace commission per line
// and per seller (shop-internal, so not part of the invoice itself)
export function getInvoiceCommissionHandler(
  request: Request,
  context: IdContext,
) {
  return asStaff(request, "invoices:read", async () => {
    const { invoiceId } = await context.params;
    let id = invoiceId;
    try {
      id = decodeURIComponent(invoiceId);
    } catch {
      // malformed escape: the number check answers 422
    }
    return respond(await getInvoiceCommission(id));
  });
}

// GET /api/v1/accounting/commissions?sellerId=   one seller's commission across invoices
export function listCommissionsHandler(request: Request) {
  return asStaff(request, "invoices:read", async () => {
    const sellerId = new URL(request.url).searchParams.get("sellerId");
    return respond(await listSellerCommissions(sellerId ?? ""));
  });
}

// POST /api/v1/accounting/reset   test environments only (ENABLE_TEST_RESET=true), like
// Admin & Identity's reset; answers 404 everywhere else.
export async function resetHandler() {
  return respond(await resetAccounting());
}

// GET /api/v1/accounting/payments   orders whose payment waits for approval
export function listPaymentsHandler(request: Request) {
  return asStaff(request, "invoices:read", async () =>
    respond(await listPaymentsToApprove()),
  );
}

type OrderContext = { params: Promise<{ orderId: string }> };

async function orderIdOf(context: OrderContext) {
  const { orderId } = await context.params;
  try {
    return decodeURIComponent(orderId);
  } catch {
    return orderId;
  }
}

// POST /api/v1/accounting/payments/{orderId}/approve
//   confirms the payment, writes the invoice, requests the shipment
export function approvePaymentHandler(request: Request, context: OrderContext) {
  return asStaff(request, "invoices:write", async () => {
    const result = await approvePayment(await orderIdOf(context));
    return respond(result, result.ok && result.data.approved ? 201 : 200);
  });
}

// POST /api/v1/accounting/payments/{orderId}/reject   the payment becomes FAILED
export function rejectPaymentHandler(request: Request, context: OrderContext) {
  return asStaff(request, "invoices:write", async () =>
    respond(await rejectPayment(await orderIdOf(context))),
  );
}

import "server-only";

import {
  invoiceNumberSchema,
  sellerIdSchema,
} from "../../schemas/invoice.schema";
import type {
  CommissionLine,
  InvoiceCommission,
  SellerCommissions,
} from "../../types/commission";
import type { AccountingResult } from "../../types/invoice";
import { sellerPayouts, toCommissionLine } from "../../utils/commission";
import {
  findInvoiceCommission,
  findSellerCommissionLines,
} from "../repositories/invoice-repository";

// Marketplace commission (contract 2.3.0). Accounting records the seller's effective rate
// and the commission on each product line when it issues the invoice (approvePayment or
// invoiceOrder); these reads show it. Callers check access first: Accounting staff through
// the routes, Marketplace for its own shop members (sellers see only their own shop).

const UNAVAILABLE = {
  ok: false,
  status: 503,
  code: "ACCOUNTING_UNAVAILABLE",
  message:
    "The shop database cannot be reached right now. Try again in a moment.",
} as const;

function invalid(message: string): AccountingResult<never> {
  return { ok: false, status: 422, code: "VALIDATION_ERROR", message };
}

async function guarded<T>(
  run: () => Promise<AccountingResult<T>>,
): Promise<AccountingResult<T>> {
  try {
    return await run();
  } catch {
    return UNAVAILABLE;
  }
}

/** The commission recorded on one invoice, per line and per seller. */
export async function getInvoiceCommission(
  invoiceId: unknown,
): Promise<AccountingResult<InvoiceCommission>> {
  const parsed = invoiceNumberSchema.safeParse(invoiceId);
  if (!parsed.success)
    return invalid("An invoice number starts with INV-, e.g. INV-123456.");
  return guarded(async () => {
    const row = await findInvoiceCommission(parsed.data);
    if (!row)
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        message: `Invoice ${parsed.data} does not exist.`,
      };
    const lines: CommissionLine[] = [];
    let linesWithoutRate = 0;
    for (const line of row.lines) {
      const mapped = toCommissionLine(row, line);
      if (mapped) lines.push(mapped);
      else if (line.orderLineId !== null) linesWithoutRate += 1;
    }
    return {
      ok: true,
      data: {
        invoiceId: row.number,
        orderId: row.orderId,
        currency: row.currency,
        lines,
        sellers: sellerPayouts(lines),
        linesWithoutRate,
      },
    };
  });
}

/**
 * One seller's commission across all invoices, newest first (at most 500 lines), with the
 * totals. For Marketplace's seller dashboard after its own membership check, and for staff.
 */
export async function listSellerCommissions(
  sellerId: unknown,
): Promise<AccountingResult<SellerCommissions>> {
  const parsed = sellerIdSchema.safeParse(sellerId);
  if (!parsed.success) return invalid("Send the seller's ID (Seller.id).");
  return guarded(async () => {
    const rows = await findSellerCommissionLines(parsed.data);
    const lines = rows
      .map((row) => toCommissionLine(row.invoice, row))
      .filter((line): line is CommissionLine => line !== null);
    return {
      ok: true,
      data: { sellerId: parsed.data, lines, totals: sellerPayouts(lines) },
    };
  });
}

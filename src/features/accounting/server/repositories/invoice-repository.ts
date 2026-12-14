import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { effectiveCommissionBasisPoints } from "@/features/marketplace/server";
import { db } from "@/server/db";
import type {
  ComputedInvoice,
  OrderForInvoice,
} from "../../utils/invoice-calculation";

// Accounting's access to the shared database. Accounting writes only Invoice and
// InvoiceLine; it reads Order, OrderLine, OrderDiscount(Allocation), Payment and Shipment,
// which other teams own (constitution: data ownership), and the order line's Seller
// (Marketplace) for the commission.

const orderSelect = {
  id: true,
  customerId: true,
  currency: true,
  shippingMinor: true,
  discountTotalMinor: true,
  grandTotalMinor: true,
  shippingMethod: { select: { name: true } },
  lines: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      productName: true,
      variantLabel: true,
      quantity: true,
      unitPriceMinor: true,
      taxRateBasisPoints: true,
      discounts: {
        select: {
          amountMinor: true,
          discount: { select: { reversedAt: true } },
        },
      },
      offerItem: {
        select: {
          offer: {
            select: {
              seller: {
                select: {
                  id: true,
                  classification: true,
                  commissionBasisPoints: true,
                },
              },
            },
          },
        },
      },
    },
  },
  discounts: { select: { shippingMinor: true, reversedAt: true } },
  payments: {
    orderBy: { createdAt: "asc" },
    select: { id: true, status: true, amountMinor: true },
  },
  invoice: { select: { number: true } },
} as const satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

export type OrderToInvoice = {
  order: OrderForInvoice;
  customerId: string;
  /**
   * Confirmed payments. Refunds do not lower it: a refund corrects an invoice, it does not
   * undo the sale, so an order refunded before it was invoiced still gets its invoice.
   */
  paidMinor: number;
  /** The payment waiting for Accounting's approval (status PENDING), if any. */
  pendingPayment?: { paymentId: string; amountMinor: number } | null;
  existingInvoiceNumber: string | null;
};

function toOrderToInvoice(row: OrderRow): OrderToInvoice {
  const confirmed = row.payments.filter((p) => p.status === "CONFIRMED");
  const pending = row.payments.find((p) => p.status === "PENDING");
  return {
    customerId: row.customerId,
    paidMinor: confirmed.reduce((sum, p) => sum + p.amountMinor, 0),
    pendingPayment: pending
      ? { paymentId: pending.id, amountMinor: pending.amountMinor }
      : null,
    existingInvoiceNumber: row.invoice?.number ?? null,
    order: {
      orderId: row.id,
      currency: row.currency,
      shippingMinor: row.shippingMinor,
      shippingLabel: row.shippingMethod.name,
      shippingDiscountMinor: row.discounts
        .filter((d) => d.reversedAt === null)
        .reduce((sum, d) => sum + d.shippingMinor, 0),
      discountTotalMinor: row.discountTotalMinor,
      grandTotalMinor: row.grandTotalMinor,
      lines: row.lines.map((line) => ({
        orderLineId: line.id,
        productName: line.productName,
        variantLabel: line.variantLabel,
        quantity: line.quantity,
        unitPriceMinor: line.unitPriceMinor,
        taxRateBasisPoints: line.taxRateBasisPoints,
        discountMinor: line.discounts
          .filter((a) => a.discount.reversedAt === null)
          .reduce((sum, a) => sum + a.amountMinor, 0),
        seller: sellerOf(line.offerItem?.offer?.seller),
      })),
    },
  };
}

/**
 * The seller's effective rate at invoicing, by Marketplace's own rule (internal shops pay
 * no commission). The order line stores no rate of its own yet; once Storefront records the
 * rate at checkout, that snapshot replaces this read.
 */
function sellerOf(
  seller:
    | {
        id: string;
        classification: "INTERNAL" | "EXTERNAL";
        commissionBasisPoints: number;
      }
    | null
    | undefined,
) {
  if (!seller) return null;
  return {
    sellerId: seller.id,
    commissionBasisPoints: effectiveCommissionBasisPoints(seller),
  };
}

export async function loadOrderToInvoice(
  orderId: string,
): Promise<OrderToInvoice | null> {
  const row = await db.order.findUnique({
    where: { id: orderId },
    select: orderSelect,
  });
  return row ? toOrderToInvoice(row) : null;
}

/**
 * Orders with a confirmed payment and no invoice yet, newest first, so new orders are
 * invoiced promptly even when old orders that cannot be invoiced are waiting.
 */
export async function findPaidOrderIdsWithoutInvoice(
  limit: number,
): Promise<string[]> {
  const rows = await db.order.findMany({
    where: {
      invoice: { is: null },
      payments: { some: { status: "CONFIRMED" } },
    },
    orderBy: { placedAt: "desc" },
    take: limit,
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/** Writes the invoice and its lines inside the caller's transaction. */
export async function writeInvoice(
  tx: Prisma.TransactionClient,
  orderId: string,
  invoice: ComputedInvoice,
): Promise<void> {
  const created = await tx.invoice.create({
    data: {
      orderId,
      number: invoice.number,
      currency: invoice.currency,
      netMinor: invoice.netMinor,
      taxMinor: invoice.taxMinor,
      grossMinor: invoice.grossMinor,
    },
    select: { id: true },
  });
  const commissionByLine = new Map(
    (invoice.commissions ?? []).map((c) => [c.lineNumber, c]),
  );
  await tx.invoiceLine.createMany({
    data: invoice.lines.map((line) => {
      const commission = commissionByLine.get(line.lineNumber);
      return {
        invoiceId: created.id,
        orderId,
        lineNumber: line.lineNumber,
        orderLineId: line.orderLineId,
        description: line.description,
        quantity: line.quantity,
        taxRateBasisPoints: line.taxRateBasisPoints,
        netMinor: line.netMinor,
        taxMinor: line.taxMinor,
        grossMinor: line.grossMinor,
        sellerId: commission?.sellerId ?? null,
        commissionBasisPoints: commission?.commissionBasisPoints ?? null,
        commissionMinor: commission?.commissionMinor ?? null,
      };
    }),
  });
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Writes the invoice and its lines in one transaction. Returns "exists" when the order
 * already has an invoice (one invoice per order: Invoice.orderId is unique).
 */
export async function insertInvoice(
  orderId: string,
  invoice: ComputedInvoice,
): Promise<"created" | "exists"> {
  try {
    await db.$transaction((tx) => writeInvoice(tx, orderId, invoice));
    return "created";
  } catch (error) {
    if (isUniqueViolation(error)) return "exists";
    throw error;
  }
}

export const invoiceSelect = {
  number: true,
  orderId: true,
  currency: true,
  issuedAt: true,
  netMinor: true,
  taxMinor: true,
  grossMinor: true,
  lines: {
    orderBy: { lineNumber: "asc" },
    select: {
      lineNumber: true,
      orderLineId: true,
      description: true,
      quantity: true,
      taxRateBasisPoints: true,
      netMinor: true,
      taxMinor: true,
      grossMinor: true,
      orderLine: {
        select: {
          unitPriceMinor: true,
          discounts: {
            select: {
              amountMinor: true,
              discount: { select: { reversedAt: true } },
            },
          },
        },
      },
    },
  },
  order: {
    select: {
      customerId: true,
      taxTotalMinor: true,
      payments: {
        where: { status: "CONFIRMED" },
        orderBy: { confirmedAt: "asc" },
        select: {
          id: true,
          amountMinor: true,
          provider: true,
          providerReference: true,
          confirmedAt: true,
          refunds: { select: { amountMinor: true } },
        },
      },
      shipment: { select: { id: true, status: true } },
    },
  },
} as const satisfies Prisma.InvoiceSelect;

export type InvoiceRow = Prisma.InvoiceGetPayload<{
  select: typeof invoiceSelect;
}>;

export function findInvoiceByNumber(
  number: string,
): Promise<InvoiceRow | null> {
  return db.invoice.findUnique({ where: { number }, select: invoiceSelect });
}

export function findInvoiceByOrderId(
  orderId: string,
): Promise<InvoiceRow | null> {
  return db.invoice.findUnique({ where: { orderId }, select: invoiceSelect });
}

/** The invoice plus what only its PDF shows: address, order date, sellers, refunds. */
export const invoiceDocumentSelect = {
  ...invoiceSelect,
  lines: {
    ...invoiceSelect.lines,
    select: {
      ...invoiceSelect.lines.select,
      orderLine: {
        select: {
          ...invoiceSelect.lines.select.orderLine.select,
          sellerDisplayName: true,
        },
      },
    },
  },
  order: {
    select: {
      ...invoiceSelect.order.select,
      placedAt: true,
      deliveryAddress: {
        select: {
          recipientName: true,
          street: true,
          postalCode: true,
          city: true,
          country: true,
        },
      },
      payments: {
        ...invoiceSelect.order.select.payments,
        select: {
          ...invoiceSelect.order.select.payments.select,
          refunds: {
            orderBy: { recordedAt: "asc" },
            select: { amountMinor: true, recordedAt: true, reason: true },
          },
        },
      },
    },
  },
} as const satisfies Prisma.InvoiceSelect;

export type InvoiceDocumentRow = Prisma.InvoiceGetPayload<{
  select: typeof invoiceDocumentSelect;
}>;

export function findInvoiceDocument(
  where: { number: string } | { orderId: string },
): Promise<InvoiceDocumentRow | null> {
  return db.invoice.findUnique({ where, select: invoiceDocumentSelect });
}

export function findInvoices(filter: {
  orderId?: string;
  customerId?: string;
}): Promise<InvoiceRow[]> {
  return db.invoice.findMany({
    where: {
      ...(filter.orderId && { orderId: filter.orderId }),
      ...(filter.customerId && { order: { customerId: filter.customerId } }),
    },
    orderBy: { issuedAt: "desc" },
    take: 200,
    select: invoiceSelect,
  });
}

const commissionLineSelect = {
  lineNumber: true,
  orderLineId: true,
  description: true,
  quantity: true,
  grossMinor: true,
  sellerId: true,
  commissionBasisPoints: true,
  commissionMinor: true,
  orderLine: { select: { sellerDisplayName: true } },
} as const satisfies Prisma.InvoiceLineSelect;

const invoiceHeadSelect = {
  number: true,
  orderId: true,
  currency: true,
  issuedAt: true,
} as const satisfies Prisma.InvoiceSelect;

export type CommissionLineRow = Prisma.InvoiceLineGetPayload<{
  select: typeof commissionLineSelect;
}>;
export type InvoiceHeadRow = Prisma.InvoiceGetPayload<{
  select: typeof invoiceHeadSelect;
}>;

/** One invoice's lines with what was recorded for the commission. */
export function findInvoiceCommission(number: string) {
  return db.invoice.findUnique({
    where: { number },
    select: {
      ...invoiceHeadSelect,
      lines: { orderBy: { lineNumber: "asc" }, select: commissionLineSelect },
    },
  });
}

/** A seller's invoice lines with a recorded commission, newest invoice first. */
export function findSellerCommissionLines(sellerId: string, limit = 500) {
  return db.invoiceLine.findMany({
    where: { sellerId, commissionMinor: { not: null } },
    orderBy: [{ invoice: { issuedAt: "desc" } }, { lineNumber: "asc" }],
    take: limit,
    select: { ...commissionLineSelect, invoice: { select: invoiceHeadSelect } },
  });
}

/** Test reset: removes every invoice (Accounting's own tables only). */
export async function deleteAllInvoices(): Promise<number> {
  return db.$transaction(async (tx) => {
    await tx.invoiceLine.deleteMany({});
    const { count } = await tx.invoice.deleteMany({});
    return count;
  });
}

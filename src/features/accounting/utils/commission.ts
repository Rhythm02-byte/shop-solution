import type { CommissionLine, SellerPayout } from "../types/commission";

// Pure mapping from stored invoice lines to the commission views (no database).

export type StoredInvoiceHead = {
  number: string;
  orderId: string;
  currency: string;
  issuedAt: Date;
};

export type StoredCommissionLine = {
  lineNumber: number;
  orderLineId: string | null;
  description: string;
  quantity: number;
  grossMinor: number;
  sellerId: string | null;
  commissionBasisPoints: number | null;
  commissionMinor: number | null;
  orderLine: { sellerDisplayName: string } | null;
};

/** The line with its commission, or null when no rate was recorded for it. */
export function toCommissionLine(
  head: StoredInvoiceHead,
  line: StoredCommissionLine,
): CommissionLine | null {
  if (
    line.sellerId === null ||
    line.commissionBasisPoints === null ||
    line.commissionMinor === null
  )
    return null;
  return {
    invoiceId: head.number,
    orderId: head.orderId,
    issuedAt: head.issuedAt.toISOString(),
    currency: head.currency,
    lineNumber: line.lineNumber,
    orderLineId: line.orderLineId,
    description: line.description,
    quantity: line.quantity,
    sellerId: line.sellerId,
    sellerName: line.orderLine?.sellerDisplayName ?? null,
    salesMinor: line.grossMinor,
    commissionBasisPoints: line.commissionBasisPoints,
    commissionRatePercent: line.commissionBasisPoints / 100,
    commissionMinor: line.commissionMinor,
    payoutMinor: line.grossMinor - line.commissionMinor,
  };
}

/** Totals per seller and currency, in the order the sellers first appear. */
export function sellerPayouts(lines: CommissionLine[]): SellerPayout[] {
  const totals = new Map<string, SellerPayout>();
  for (const line of lines) {
    const key = `${line.sellerId}\u0000${line.currency}`;
    const current = totals.get(key);
    if (!current) {
      totals.set(key, {
        sellerId: line.sellerId,
        sellerName: line.sellerName,
        currency: line.currency,
        commissionRatePercent: line.commissionRatePercent,
        salesMinor: line.salesMinor,
        commissionMinor: line.commissionMinor,
        payoutMinor: line.payoutMinor,
      });
      continue;
    }
    current.salesMinor += line.salesMinor;
    current.commissionMinor += line.commissionMinor;
    current.payoutMinor += line.payoutMinor;
    current.sellerName ??= line.sellerName;
    if (current.commissionRatePercent !== line.commissionRatePercent)
      current.commissionRatePercent = null;
  }
  return [...totals.values()];
}

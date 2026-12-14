// Accounting's invoice rules, as pure functions (no database). The same rules as the
// Accounting service (src/features/accounting/api, contract 0.5.0):
// - money is int cents; prices in the shop include VAT;
// - VAT per line, on the line total after its discount: gross x rate / (100 % + rate),
//   rounded half up to the cent; net = gross - VAT; totals are the sums of the lines;
// - discounts are taken as stored (OrderDiscountAllocation.amountMinor), never recalculated;
// - shipping is its own line at 19 %;
// - the invoice must add up to exactly what the customer paid (Order.grandTotalMinor);
// - Marketplace commission per product line: the line total incl. VAT after its discount
//   x the seller's effective rate / 10000, rounded half up (Marketplace README, contract
//   2.3.0). The shop keeps the commission; the seller is owed the rest (the payout).

export const SHIPPING_TAX_RATE_BASIS_POINTS = 1900;
export const MAX_COMMISSION_BASIS_POINTS = 10_000;

/** a / b rounded half up, for a >= 0 and b > 0, in integers only (no float rounding). */
export function divideHalfUp(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}

/** VAT contained in a VAT-inclusive amount, e.g. 5391 at 1900 bp -> 861. */
export function includedVatMinor(
  grossMinor: number,
  taxRateBasisPoints: number,
): number {
  return divideHalfUp(
    grossMinor * taxRateBasisPoints,
    10_000 + taxRateBasisPoints,
  );
}

/** Commission on a VAT-inclusive line total, e.g. 5391 at 1000 bp -> 539. */
export function commissionOfMinor(
  grossMinor: number,
  commissionBasisPoints: number,
): number {
  return divideHalfUp(grossMinor * commissionBasisPoints, 10_000);
}

/** The Marketplace seller of an order line and its effective rate (0 for internal shops). */
export type LineSeller = {
  sellerId: string;
  commissionBasisPoints: number;
};

export type OrderLineForInvoice = {
  orderLineId: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  unitPriceMinor: number;
  taxRateBasisPoints: number;
  /** Sum of the line's OrderDiscountAllocation.amountMinor (not reversed). */
  discountMinor: number;
  /** Null or missing: no commission is recorded for the line (unknown). */
  seller?: LineSeller | null;
};

export type OrderForInvoice = {
  orderId: string;
  currency: string;
  lines: OrderLineForInvoice[];
  shippingMinor: number;
  shippingLabel: string;
  /** Sum of OrderDiscount.shippingMinor (not reversed), e.g. free shipping. */
  shippingDiscountMinor: number;
  discountTotalMinor: number;
  grandTotalMinor: number;
};

export type ComputedInvoiceLine = {
  lineNumber: number;
  orderLineId: string | null;
  description: string;
  quantity: number;
  taxRateBasisPoints: number;
  netMinor: number;
  taxMinor: number;
  grossMinor: number;
};

/** Commission recorded on one product line of the invoice (stored on its InvoiceLine). */
export type ComputedCommission = {
  lineNumber: number;
  sellerId: string;
  commissionBasisPoints: number;
  commissionMinor: number;
};

export type ComputedInvoice = {
  number: string;
  currency: string;
  netMinor: number;
  taxMinor: number;
  grossMinor: number;
  lines: ComputedInvoiceLine[];
  /**
   * One entry per product line with a known seller rate (never shipping). Omitted when no
   * line has one, e.g. an order line whose seller could not be read: commission unknown.
   */
  commissions?: ComputedCommission[];
};

export type InvoiceProblem = {
  code: "INVALID_ORDER" | "DISCOUNT_NOT_ALLOCATED" | "TOTAL_MISMATCH";
  message: string;
};

/** O-123456 -> INV-123456, ORD-1042 -> INV-1042, a cuid -> INV-<cuid>. */
export function invoiceNumberFor(orderId: string): string {
  const match = /^(?:O|ORD)-(.+)$/.exec(orderId);
  return `INV-${match ? match[1] : orderId}`;
}

function cents(value: number) {
  return Number.isInteger(value) && value >= 0;
}

function lineOf(
  lineNumber: number,
  orderLineId: string | null,
  description: string,
  quantity: number,
  taxRateBasisPoints: number,
  grossMinor: number,
): ComputedInvoiceLine {
  const taxMinor = includedVatMinor(grossMinor, taxRateBasisPoints);
  return {
    lineNumber,
    orderLineId,
    description: description.slice(0, 200),
    quantity,
    taxRateBasisPoints,
    netMinor: grossMinor - taxMinor,
    taxMinor,
    grossMinor,
  };
}

function validRate(seller: LineSeller) {
  return (
    seller.sellerId.length > 0 &&
    cents(seller.commissionBasisPoints) &&
    seller.commissionBasisPoints <= MAX_COMMISSION_BASIS_POINTS
  );
}

export function computeInvoice(
  order: OrderForInvoice,
):
  | { ok: true; invoice: ComputedInvoice }
  | { ok: false; problem: InvoiceProblem } {
  const invalid = (message: string) =>
    ({ ok: false, problem: { code: "INVALID_ORDER", message } }) as const;

  if (order.lines.length === 0) return invalid("The order has no lines.");
  const lines: ComputedInvoiceLine[] = [];
  const commissions: ComputedCommission[] = [];
  let lineDiscounts = 0;

  for (const line of order.lines) {
    const numbers = [
      line.quantity,
      line.unitPriceMinor,
      line.taxRateBasisPoints,
      line.discountMinor,
    ];
    if (!numbers.every(cents) || line.quantity < 1)
      return invalid(`Order line ${line.orderLineId} has an invalid amount.`);
    const lineAmount = line.unitPriceMinor * line.quantity;
    if (line.discountMinor > lineAmount)
      return invalid(
        `The discount on order line ${line.orderLineId} is larger than the line.`,
      );
    if (line.seller && !validRate(line.seller))
      return invalid(
        `The seller's commission rate on order line ${line.orderLineId} must be a whole number from 0 to ${MAX_COMMISSION_BASIS_POINTS} basis points.`,
      );
    lineDiscounts += line.discountMinor;
    const description = line.variantLabel
      ? `${line.productName} (${line.variantLabel})`
      : line.productName;
    const computed = lineOf(
      lines.length + 1,
      line.orderLineId,
      description,
      line.quantity,
      line.taxRateBasisPoints,
      lineAmount - line.discountMinor,
    );
    lines.push(computed);
    if (line.seller)
      commissions.push({
        lineNumber: computed.lineNumber,
        sellerId: line.seller.sellerId,
        commissionBasisPoints: line.seller.commissionBasisPoints,
        commissionMinor: commissionOfMinor(
          computed.grossMinor,
          line.seller.commissionBasisPoints,
        ),
      });
  }

  const amounts = [
    order.shippingMinor,
    order.shippingDiscountMinor,
    order.discountTotalMinor,
    order.grandTotalMinor,
  ];
  if (!amounts.every(cents)) return invalid("The order has an invalid total.");
  if (order.shippingDiscountMinor > order.shippingMinor)
    return invalid("The shipping discount is larger than the shipping cost.");
  const shippingGross = order.shippingMinor - order.shippingDiscountMinor;
  if (shippingGross > 0)
    lines.push(
      lineOf(
        lines.length + 1,
        null,
        `Shipping (${order.shippingLabel})`,
        1,
        SHIPPING_TAX_RATE_BASIS_POINTS,
        shippingGross,
      ),
    );

  const unallocated =
    order.discountTotalMinor - lineDiscounts - order.shippingDiscountMinor;
  if (unallocated !== 0)
    return {
      ok: false,
      problem: {
        code: "DISCOUNT_NOT_ALLOCATED",
        message: `The order's discount (${order.discountTotalMinor} cents) does not match its line allocations (${lineDiscounts + order.shippingDiscountMinor} cents), so the VAT per line cannot be computed.`,
      },
    };

  const sum = (pick: (line: ComputedInvoiceLine) => number) =>
    lines.reduce((total, line) => total + pick(line), 0);
  const invoice: ComputedInvoice = {
    number: invoiceNumberFor(order.orderId),
    currency: order.currency,
    netMinor: sum((line) => line.netMinor),
    taxMinor: sum((line) => line.taxMinor),
    grossMinor: sum((line) => line.grossMinor),
    lines,
    ...(commissions.length > 0 && { commissions }),
  };
  if (invoice.grossMinor !== order.grandTotalMinor)
    return {
      ok: false,
      problem: {
        code: "TOTAL_MISMATCH",
        message: `The invoice would total ${invoice.grossMinor} cents, but the order's grand total is ${order.grandTotalMinor} cents.`,
      },
    };
  return { ok: true, invoice };
}

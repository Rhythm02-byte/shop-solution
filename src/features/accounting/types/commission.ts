// Marketplace commission as Accounting records it (contract 2.3.0). Accounting stores the
// seller's effective rate and the commission on each product line of the invoice when it
// issues the invoice. Commission is shop-internal: it is not part of the customer's invoice
// (getInvoice / getInvoiceForOrder / the PDF) and is read through these types only.

/** One invoice line of a Marketplace seller with its recorded commission. */
export type CommissionLine = {
  invoiceId: string;
  orderId: string;
  issuedAt: string;
  currency: string;
  lineNumber: number;
  orderLineId: string | null;
  description: string;
  quantity: number;
  sellerId: string;
  /** Shop name as the order line stored it at checkout (OrderLine.sellerDisplayName). */
  sellerName: string | null;
  /** The line total incl. VAT after its discount: what the customer paid for the line. */
  salesMinor: number;
  /** The seller's effective rate when the invoice was issued (0 for internal shops). */
  commissionBasisPoints: number;
  commissionRatePercent: number;
  /** salesMinor x rate / 10000, rounded half up. The shop keeps it. */
  commissionMinor: number;
  /** salesMinor - commissionMinor: what the shop owes the seller for the line. */
  payoutMinor: number;
};

/** One seller's totals, per currency. */
export type SellerPayout = {
  sellerId: string;
  sellerName: string | null;
  currency: string;
  /** The rate on every line, or null when the lines carry different rates. */
  commissionRatePercent: number | null;
  salesMinor: number;
  commissionMinor: number;
  payoutMinor: number;
};

/** The commission on one invoice (staff only). */
export type InvoiceCommission = {
  invoiceId: string;
  orderId: string;
  currency: string;
  lines: CommissionLine[];
  sellers: SellerPayout[];
  /**
   * Product lines without a recorded rate: invoices issued before contract 2.3.0, or a line
   * whose seller could not be read. Their commission stays unknown; it is never guessed.
   */
  linesWithoutRate: number;
};

/** One seller's commission across invoices, newest invoice first. */
export type SellerCommissions = {
  sellerId: string;
  lines: CommissionLine[];
  totals: SellerPayout[];
};

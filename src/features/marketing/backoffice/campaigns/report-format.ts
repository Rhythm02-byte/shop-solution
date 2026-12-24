import type { CampaignReport } from "./report-client";

/** "107.82 EUR": the API's amount with 2 places and the currency (docs/ui-spec.md money format). */
export function formatMoney(amount: number, currency: string) {
  return `${amount.toFixed(2)} ${currency}`;
}

/** "+200.0 %", "-33.3 %", or a dash while there is no cost to compare with. */
export function formatRoi(roiPercent: number | null) {
  if (roiPercent === null) return "—";
  return `${roiPercent > 0 ? "+" : ""}${roiPercent.toFixed(1)} %`;
}

/** The typed cost: null for an empty field, undefined when it is not an amount. */
export function parseCost(text: string): number | null | undefined {
  const typed = text.trim();
  if (!typed) return null;
  return /^\d+([.,]\d{1,2})?$/.test(typed)
    ? Number(typed.replace(",", "."))
    : undefined;
}

type InvoiceCounts = Pick<CampaignReport, "orders" | "invoicedOrders">;

/** Short form for the list: how far the numbers rest on Accounting's invoices. */
export function accountingUse({ orders, invoicedOrders }: InvoiceCounts) {
  if (orders === 0) return "No orders";
  if (invoicedOrders === 0) return "Not used";
  return invoicedOrders === orders
    ? "Used"
    : `Used for ${invoicedOrders} of ${orders}`;
}

/** MAR-43 AC2: says in words whether Accounting's data was used. */
export function accountingLabel({ orders, invoicedOrders }: InvoiceCounts) {
  if (orders === 0)
    return "Accounting data not used: no order is credited to this campaign yet.";
  if (invoicedOrders === 0)
    return "Accounting data not used: no credited order has an invoice yet. Revenue comes from the saved orders.";
  if (invoicedOrders === orders)
    return "Accounting data used: revenue comes from the invoices of all credited orders.";
  return `Accounting data partly used: ${invoicedOrders} of ${orders} credited orders have an invoice. For the others, revenue comes from the saved order.`;
}

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Button } from "@/shared/components/ui/button";
import type { InvoiceCommission } from "../types/commission";
import type { Invoice } from "../types/invoice";
import { formatMinor } from "../utils/money";
import { PAYMENT_STATUS_LABEL } from "../utils/payment-status";
import { RetryShipment } from "./payment-decision";
// Logistics' shipment statuses (ShipmentStatus in the shared schema).
const SHIPMENT_LABEL: Record<string, string> = {
  CREATED: "Shipment created",
  LABEL_CREATED: "Label created",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  DELIVERY_FAILED: "Delivery failed",
  RETURNED: "Returned",
  CANCELLED: "Cancelled",
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Berlin",
});
function formatDate(iso: string | null) {
  if (!iso) return "–";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
}

function Th({ children, end }: { children: React.ReactNode; end?: boolean }) {
  return (
    <th
      scope="col"
      className={`py-2 pr-4 font-medium last:pr-0 ${end ? "text-right" : ""}`}
    >
      {children}
    </th>
  );
}

function ratePercent(percent: number | null) {
  if (percent === null) return "mixed";
  return `${percent.toLocaleString("en-GB", { maximumFractionDigits: 2 })} %`;
}

/** Marketplace commission on the invoice: shop-internal, never on the customer's PDF. */
function CommissionSection({
  commission,
  money,
}: {
  commission: InvoiceCommission;
  money: (minor: number | null) => string;
}) {
  const unknown =
    commission.linesWithoutRate > 0 ? (
      <p className="text-sm text-muted-foreground">
        {commission.linesWithoutRate === 1
          ? "1 product line has"
          : `${commission.linesWithoutRate} product lines have`}{" "}
        no recorded commission rate (invoiced before commissions were recorded),
        so their commission is unknown.
      </p>
    ) : null;
  return (
    <section aria-labelledby="commission-title" className="grid gap-2">
      <h3 id="commission-title" className="font-semibold">
        Marketplace commission
      </h3>
      <p className="text-sm text-muted-foreground">
        The seller&apos;s rate when the invoice was issued (internal shops pay
        none), on each line&apos;s total incl. VAT after its discount, rounded
        half up. The shop keeps the commission and owes the seller the payout.
        Shop-internal: not shown to the customer.
      </p>
      {commission.sellers.length === 0 ? (
        (unknown ?? (
          <p className="text-sm text-muted-foreground">
            No Marketplace seller on this invoice.
          </p>
        ))
      ) : (
        <>
          <div
            role="region"
            aria-label="Commission per seller"
            tabIndex={0}
            className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">
                Commission and payout per seller on this invoice.
              </caption>
              <thead className="border-b text-muted-foreground">
                <tr>
                  <Th>Seller</Th>
                  <Th end>Rate</Th>
                  <Th end>Sales incl. VAT</Th>
                  <Th end>Commission</Th>
                  <Th end>Payout to seller</Th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {commission.sellers.map((seller) => (
                  <tr
                    key={`${seller.sellerId}-${seller.currency}`}
                    className="border-b"
                  >
                    <td className="py-2 pr-4 font-medium">
                      {seller.sellerName ?? seller.sellerId}
                      <span className="block font-mono text-xs font-normal text-muted-foreground">
                        {seller.sellerId}
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {ratePercent(seller.commissionRatePercent)}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {money(seller.salesMinor)}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {money(seller.commissionMinor)}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {money(seller.payoutMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {unknown}
        </>
      )}
    </section>
  );
}

export function InvoiceDetail({
  invoice,
  mayWrite = false,
  commission = null,
}: {
  invoice: Invoice;
  mayWrite?: boolean;
  /** Staff only; null when it could not be read. */
  commission?: InvoiceCommission | null;
}) {
  const money = (minor: number | null) =>
    minor === null ? "–" : formatMinor(minor, invoice.currency);
  return (
    <Card aria-labelledby="invoice-title">
      <CardHeader>
        <CardTitle>
          <h2 id="invoice-title" className="text-xl">
            Invoice {invoice.invoiceId}
          </h2>
        </CardTitle>
        <CardDescription>
          Order <span className="font-mono">{invoice.orderId}</span> · Customer{" "}
          <span className="font-mono">{invoice.customerId}</span> · issued{" "}
          {formatDate(invoice.issuedAt)}
        </CardDescription>
        <div className="pt-2">
          <Button asChild variant="outline" size="sm">
            <a
              href={`/api/v1/accounting/invoices/${encodeURIComponent(invoice.invoiceId)}/pdf`}
              download
            >
              Download PDF
            </a>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-6">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="font-medium">
              {PAYMENT_STATUS_LABEL[invoice.paymentStatus]}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Shipment</dt>
            <dd className="font-medium">
              {invoice.shipmentStatus
                ? (SHIPMENT_LABEL[invoice.shipmentStatus] ??
                  invoice.shipmentStatus)
                : "No shipment yet"}
              {invoice.shipmentId && (
                <span className="block font-mono font-normal">
                  {invoice.shipmentId}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Discount</dt>
            <dd className="font-medium tabular-nums">
              {money(invoice.discountTotalMinor)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Total incl. VAT</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {money(invoice.grossTotalMinor)}
            </dd>
          </div>
        </dl>

        {mayWrite &&
          invoice.paymentStatus === "paid" &&
          invoice.shipmentStatus === null && (
            <RetryShipment orderId={invoice.orderId} />
          )}

        <div
          role="region"
          aria-label="Invoice lines"
          tabIndex={0}
          className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">
              Invoice lines. Prices include VAT; VAT is computed per line after
              the discount.
            </caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                <Th>Item</Th>
                <Th end>Qty</Th>
                <Th end>Unit price</Th>
                <Th end>Discount</Th>
                <Th end>Net</Th>
                <Th end>VAT</Th>
                <Th end>Total</Th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {invoice.lines.map((line) => (
                <tr key={line.lineNumber} className="border-b">
                  <td className="py-2 pr-4 font-medium">{line.description}</td>
                  <td className="py-2 pr-4 text-right">{line.quantity}</td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.unitPriceMinor)}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {line.discountMinor ? `−${money(line.discountMinor)}` : "–"}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.netMinor)}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {money(line.vatMinor)}{" "}
                    <span className="text-muted-foreground">
                      ({line.vatRatePercent} %)
                    </span>
                  </td>
                  <td className="py-2 text-right font-medium">
                    {money(line.grossMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr>
                <th scope="row" colSpan={4} className="pt-3 text-right">
                  Totals
                </th>
                <td className="pt-3 pr-4 text-right">
                  {money(invoice.netTotalMinor)}
                </td>
                <td className="pt-3 pr-4 text-right">
                  {money(invoice.vatTotalMinor)}
                </td>
                <td className="pt-3 text-right font-semibold">
                  {money(invoice.grossTotalMinor)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <section aria-labelledby="payments-title" className="grid gap-2">
          <h3 id="payments-title" className="font-semibold">
            Payments
          </h3>
          {invoice.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No payment booked yet.
            </p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {invoice.payments.map((payment) => (
                <li key={payment.paymentId}>
                  <span className="font-medium tabular-nums">
                    {money(payment.amountMinor)}
                  </span>{" "}
                  confirmed {formatDate(payment.confirmedAt)}
                  {payment.provider && <> via {payment.provider}</>} · reference{" "}
                  <span className="font-mono">
                    {payment.providerReference ?? payment.paymentId}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {commission && (
          <CommissionSection commission={commission} money={money} />
        )}

        {invoice.checkoutVatMinor !== invoice.vatTotalMinor && (
          <p className="rounded-md border border-border-emphasis p-3 text-sm">
            Checkout stored a VAT of {money(invoice.checkoutVatMinor)} for this
            order. The invoice is the binding tax document and shows{" "}
            {money(invoice.vatTotalMinor)}: VAT per line after the discount,
            rounded half up.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

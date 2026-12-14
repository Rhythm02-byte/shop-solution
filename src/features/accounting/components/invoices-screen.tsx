import "server-only";

import Link from "next/link";
import { headers } from "next/headers";
import { ProjectHeader } from "@/shared/components/project-header";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  getInvoice,
  invoicePaidOrders,
  listInvoices,
} from "../server/services/invoices";
import { getInvoiceCommission } from "../server/services/commissions";
import { listPaymentsToApprove } from "../server/services/payments";
import { checkAccountingStaff } from "../server/session";
import { formatMinor } from "../utils/money";
import { PAYMENT_STATUS_LABEL } from "../utils/payment-status";
import { InvoiceDetail } from "./invoice-detail";
import { PaymentsToApprove } from "./payment-decision";

const ACCESS_MESSAGES = {
  401: "Sign in with the shared shop login to see invoices.",
  403: "Your account may not see invoices. Ask an administrator for the accountant role.",
  503: "Your login cannot be checked right now. Reload the page in a moment.",
};

type Search = { orderId?: string; invoice?: string };

function single(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

/** /accounting/invoices: Accounting approves payments; every approved order gets its invoice. */
export async function InvoicesScreen({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const requestHeaders = await headers();
  const access = await checkAccountingStaff(requestHeaders, "invoices:read");
  // Accounts that may also create invoices approve payments and pick up paid orders.
  const mayWrite =
    access.ok &&
    (await checkAccountingStaff(requestHeaders, "invoices:write")).ok;
  const search: Search = {
    orderId: single(searchParams.orderId),
    invoice: single(searchParams.invoice),
  };
  return (
    <>
      <ProjectHeader />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-5 py-8 sm:px-8 sm:py-12">
        <header className="grid gap-1">
          <h1 className="text-2xl font-semibold">Invoices</h1>
          <p className="text-muted-foreground">
            Accounting approves each payment; every approved order becomes one
            invoice with German VAT and goes to Logistics.
          </p>
        </header>
        {access.ok ? (
          <InvoicesContent search={search} mayWrite={mayWrite} />
        ) : (
          <Card>
            <CardContent className="p-6">
              <p role="alert">{ACCESS_MESSAGES[access.status]}</p>
            </CardContent>
          </Card>
        )}
      </main>
    </>
  );
}

async function InvoicesContent({
  search,
  mayWrite,
}: {
  search: Search;
  mayWrite: boolean;
}) {
  // Invoice paid orders first, so the list below already shows them.
  const sync = mayWrite ? await invoicePaidOrders() : null;
  const [listed, selected, commission, toApprove] = await Promise.all([
    listInvoices(search.orderId ? { orderId: search.orderId } : {}),
    search.invoice ? getInvoice(search.invoice) : Promise.resolve(null),
    search.invoice
      ? getInvoiceCommission(search.invoice)
      : Promise.resolve(null),
    listPaymentsToApprove(),
  ]);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Payments to approve</h2>
          </CardTitle>
          <CardDescription>
            Orders Storefront saved with a pending payment. Approve to confirm
            the payment, issue the invoice and send the order to Logistics;
            reject to stop it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {toApprove.ok ? (
            <PaymentsToApprove payments={toApprove.data} mayWrite={mayWrite} />
          ) : (
            <p role="alert" className="text-sm text-destructive">
              {toApprove.message}
            </p>
          )}
        </CardContent>
      </Card>

      {sync?.ok && sync.data.created.length > 0 && (
        <p role="status" className="text-sm">
          {sync.data.created.length === 1
            ? "1 new paid order was invoiced: "
            : `${sync.data.created.length} new paid orders were invoiced: `}
          {sync.data.created.join(", ")}.
        </p>
      )}
      {sync?.ok && sync.data.problems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Paid orders without an invoice</h2>
            </CardTitle>
            <CardDescription>
              These orders are paid, but their stored amounts do not add up, so
              Accounting issued no invoice. The order owner (Storefront) has to
              correct them.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul role="alert" className="grid gap-2 text-sm">
              {sync.data.problems.map((problem) => (
                <li key={problem.orderId}>
                  <span className="font-mono">{problem.orderId}</span>:{" "}
                  {problem.message}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {sync && !sync.ok && (
        <p role="alert" className="text-sm text-destructive">
          {sync.message}
        </p>
      )}

      {selected &&
        (selected.ok ? (
          <InvoiceDetail
            invoice={selected.data}
            mayWrite={mayWrite}
            commission={commission?.ok ? commission.data : null}
          />
        ) : (
          <Card>
            <CardContent className="p-6">
              <p role="alert">{selected.message}</p>
            </CardContent>
          </Card>
        ))}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>All invoices</h2>
          </CardTitle>
          <CardDescription>
            Filter by the shop&apos;s order ID, e.g. from an order page.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <form
            method="get"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="grid flex-1 gap-2">
              <Label htmlFor="orderId">Order ID</Label>
              <Input
                id="orderId"
                name="orderId"
                defaultValue={search.orderId ?? ""}
                placeholder="e.g. O-123456"
                autoComplete="off"
                className="min-h-11"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="outline" className="min-h-11">
                Filter
              </Button>
              {search.orderId && (
                <Button asChild variant="link" className="min-h-11">
                  <Link href="/accounting/invoices">Show all</Link>
                </Button>
              )}
            </div>
          </form>

          {!listed.ok ? (
            <p role="alert" className="text-sm text-destructive">
              {listed.message}
            </p>
          ) : listed.data.length === 0 ? (
            <p className="text-muted-foreground">
              {search.orderId
                ? "This order has no invoice: its payment is not approved (or it failed)."
                : "No invoices yet. They appear here once a payment is approved."}
            </p>
          ) : (
            <div
              role="region"
              aria-label="Invoices table"
              tabIndex={0}
              className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Invoice
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Order
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Payment
                    </th>
                    <th
                      scope="col"
                      className="py-2 text-right font-medium tabular-nums"
                    >
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {listed.data.map((invoice) => (
                    <tr
                      key={invoice.invoiceId}
                      className="border-b last:border-0"
                    >
                      <td className="py-2 pr-4">
                        <Link
                          href={`/accounting/invoices?invoice=${encodeURIComponent(invoice.invoiceId)}`}
                          aria-current={
                            invoice.invoiceId === search.invoice
                              ? "page"
                              : undefined
                          }
                          className="inline-flex min-h-11 items-center rounded-sm font-mono text-link underline underline-offset-4"
                        >
                          {invoice.invoiceId}
                        </Link>
                      </td>
                      <td className="py-2 pr-4 font-mono">{invoice.orderId}</td>
                      <td className="py-2 pr-4">
                        {PAYMENT_STATUS_LABEL[invoice.paymentStatus]}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {formatMinor(invoice.grossTotalMinor, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

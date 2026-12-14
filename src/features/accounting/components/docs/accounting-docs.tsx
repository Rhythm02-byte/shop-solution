import Link from "next/link";
import { ProjectHeader } from "@/shared/components/project-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

const repo = "https://github.com/rohit4242/shop-solution/blob/main";

const sections = [
  { id: "handover", title: "Payment approval and invoice" },
  { id: "reads", title: "What Accounting reads" },
  { id: "rules", title: "VAT and totals" },
  { id: "read", title: "Reading invoices" },
  { id: "pdf", title: "Invoice PDF" },
  { id: "commission", title: "Marketplace commission" },
  { id: "errors", title: "Errors" },
  { id: "reset", title: "Reset for tests" },
  { id: "run", title: "Run it locally" },
  { id: "contracts", title: "Contracts" },
];

const approvalExample = `import { approvePayment } from "@/features/accounting/server";

// What the "Approve" button does (or POST /api/v1/accounting/payments/{orderId}/approve):
const result = await approvePayment("O-123456");
if (result.ok) {
  // result.data.invoice.invoiceId    "INV-123456"
  // result.data.shipment.kind        "created" | "exists" | "no_address" | "rejected" | "unavailable"
}`;

const pdfExample = `import { getInvoicePdfForOrder } from "@/features/accounting/server";

// In Storefront's own route, after its session check found the signed-in customer:
const result = await getInvoicePdfForOrder({ orderId, customerId });
if (!result.ok) {
  // 404: no invoice yet, or not this customer's order; 422 invalid input; 503 try later
  return Response.json(
    { error: { code: result.code, message: result.message } },
    { status: result.status },
  );
}
return new Response(result.data.bytes, {
  headers: {
    "Content-Type": result.data.contentType, // "application/pdf"
    "Content-Disposition": \`attachment; filename="\${result.data.fileName}"\`,
    "Cache-Control": "no-store",
  },
});`;

const commissionExample = `import { listSellerCommissions } from "@/features/accounting/server";

// In Marketplace's seller dashboard, after its own check that the user belongs to the shop:
const result = await listSellerCommissions(sellerId);
if (result.ok) {
  // result.data.lines[i]: invoiceId, description, salesMinor, commissionRatePercent,
  //                       commissionMinor, payoutMinor
  // result.data.totals[0]: { currency, salesMinor, commissionMinor, payoutMinor }
}`;

const reads: [string, string, string][] = [
  [
    "Order",
    "id, customerId, currency, shippingMinor, discountTotalMinor, grandTotalMinor, taxTotalMinor",
    "Written by Storefront (checkout).",
  ],
  [
    "OrderLine",
    "id, productName, variantLabel, quantity, unitPriceMinor, taxRateBasisPoints",
    "One invoice line per order line.",
  ],
  [
    "OrderDiscountAllocation",
    "amountMinor per line (not reversed)",
    "Marketing's discount, taken as stored.",
  ],
  [
    "OrderDiscount",
    "shippingMinor (not reversed)",
    "A free-shipping discount.",
  ],
  [
    "ShippingMethod",
    "id, name",
    "Shipping becomes its own line; STANDARD or EXPRESS for Logistics.",
  ],
  [
    "OrderAddress",
    "recipientName, street, postalCode, city, country",
    "Sent to Logistics with the shipment request; the invoice address on the PDF.",
  ],
  [
    "Refund",
    "amountMinor, recordedAt, reason",
    "Listed on the invoice; the issued invoice never changes.",
  ],
  [
    "Payment",
    "status, amountMinor, provider, providerReference, confirmedAt",
    "Storefront saves it PENDING; Accounting sets CONFIRMED (approve) or FAILED (reject). The only field Accounting changes outside its own tables.",
  ],
  ["Shipment", "status", "Shown on the invoice (Logistics)."],
  [
    "Seller (via OrderLine → OfferItem → Offer)",
    "id, classification, commissionBasisPoints",
    "Marketplace's effective rate, recorded as the line's commission when the invoice is issued.",
  ],
];

const errors: [string, string, string][] = [
  ["404", "NOT_FOUND", "No such order or invoice."],
  [
    "409",
    "NO_PENDING_PAYMENT",
    "Approve / reject: the order has no payment waiting (already decided, or none).",
  ],
  [
    "422",
    "AMOUNT_MISMATCH",
    "Approve: the pending payment does not equal Order.grandTotalMinor. The payment stays pending.",
  ],
  [
    "409",
    "NOT_PAID",
    "The order has no confirmed payment for its total yet. Try again after the payment.",
  ],
  [
    "422",
    "DISCOUNT_NOT_ALLOCATED",
    "The order's discount total does not match its line allocations, so VAT per line cannot be computed. Nothing is written; the order owner corrects the order.",
  ],
  [
    "422",
    "TOTAL_MISMATCH",
    "The invoice lines would not add up to Order.grandTotalMinor. Nothing is written.",
  ],
  [
    "422",
    "INVALID_ORDER / VALIDATION_ERROR",
    "A stored amount or the request is invalid.",
  ],
  [
    "401 / 403",
    "UNAUTHENTICATED / FORBIDDEN",
    "HTTP routes only: not signed in, or without invoices:read / invoices:write.",
  ],
  [
    "503",
    "ACCOUNTING_UNAVAILABLE",
    "The database cannot be reached. The order stays paid; try again later.",
  ],
];

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-md border bg-muted p-4 text-xs leading-relaxed">
      <code>{children}</code>
    </pre>
  );
}

function Table({
  head,
  rows,
  label,
}: {
  head: string[];
  rows: string[][];
  label: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.join("|")}
              className="border-b align-top last:border-0"
            >
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={`py-2 pr-4 ${i < 2 ? "font-mono text-xs" : ""}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id={`${id}-title`} className="text-xl">
              {title}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm leading-relaxed">
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

const link = "rounded-sm text-link underline underline-offset-4";

/** /docs/accounting: how other teams use Accounting in the shared app. */
export function AccountingDocs() {
  return (
    <>
      <ProjectHeader />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-5 py-12 sm:px-8 sm:py-16">
        <header className="grid gap-3">
          <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            Developer documentation
          </p>
          <h1 className="font-display text-4xl tracking-tight sm:text-5xl">
            Accounting
          </h1>
          <p className="max-w-3xl text-base text-muted-foreground">
            Accounting approves each payment, turns every approved order into
            exactly one invoice with German VAT, stored in the shared{" "}
            <code>Invoice</code> and <code>InvoiceLine</code> tables, releases
            the order to Logistics, and shows the invoices in the{" "}
            <Link href="/accounting/invoices" className={link}>
              invoice workspace
            </Link>
            . It never moves money.
          </p>
        </header>

        <nav aria-label="On this page">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className={`${link} inline-flex min-h-11 items-center`}
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <Section
          id="handover"
          title="Payment approval and invoice (story steps f, g, k)"
        >
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Storefront saves the order with its <code>Payment</code> in status{" "}
              <code>PENDING</code>. The customer sees &quot;Pending Accounting
              approval&quot;.
            </li>
            <li>
              Accounting staff review it under{" "}
              <strong>Payments to approve</strong> in the invoice workspace.
            </li>
            <li>
              <strong>Approve:</strong> the payment becomes{" "}
              <code>CONFIRMED</code> and the invoice is written, in one
              transaction. Only then is the order released to Logistics:
              Accounting requests the shipment (Logistics{" "}
              <code>POST /shipments</code>, agreed in session 7). If Logistics
              is down, the approval stands and the shipment can be requested
              again from the invoice.
            </li>
            <li>
              <strong>Reject:</strong> the payment becomes <code>FAILED</code>;
              no invoice, no shipment.
            </li>
          </ol>
          <p>
            Storefront never creates an invoice. Invoice number:{" "}
            <code>INV-</code> plus the order number (<code>O-123456</code> →{" "}
            <code>INV-123456</code>). Approval needs <code>invoices:write</code>{" "}
            (accountant role).
          </p>
          <Code>{approvalExample}</Code>
        </Section>

        <Section id="reads" title="What Accounting reads">
          <p>
            Accounting writes only <code>Invoice</code> and{" "}
            <code>InvoiceLine</code>. It reads these rows, which other teams
            own:
          </p>
          <Table
            label="Rows Accounting reads"
            head={["Table", "Fields", "Note"]}
            rows={reads}
          />
        </Section>

        <Section id="rules" title="VAT and totals">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              The invoice is the binding tax document. VAT per line, on the line
              total after its discount: gross × rate / (100 % + rate), rounded
              half up to the cent. The totals are the sums of the lines.
            </li>
            <li>
              Discounts are taken as Marketing stored them (
              <code>OrderDiscountAllocation.amountMinor</code>). Accounting
              never recalculates them.
            </li>
            <li>Shipping is invoiced as its own line at 19 %.</li>
            <li>
              The invoice must add up to exactly{" "}
              <code>Order.grandTotalMinor</code>, the amount paid. If it does
              not, Accounting writes nothing and lists the order under
              &quot;Paid orders without an invoice&quot;.
            </li>
            <li>
              If checkout stored a different VAT (
              <code>Order.taxTotalMinor</code>
              ), the invoice keeps its own VAT and shows a note. Example: a
              mouse 59.90 with 10 % off and shipping 4.99 gives 8.61 + 0.80 =
              9.41 per line; VAT taken once on the 58.90 total would give 9.40.
            </li>
            <li>
              A refund never changes the issued invoice. It is listed against it
              and the payment status becomes <code>partially_refunded</code> or{" "}
              <code>refunded</code>. An order refunded before it was invoiced
              still gets its invoice.
            </li>
          </ul>
        </Section>

        <Section id="read" title="Reading invoices (story step o)">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <code>getInvoiceForOrder(orderId)</code> or{" "}
              <code>GET /api/v1/accounting/invoices?orderId=…</code>: the
              invoice of one order; none means no invoice (e.g. the failed
              purchase of step l).
            </li>
            <li>
              <code>getInvoice(&quot;INV-…&quot;)</code> or{" "}
              <code>GET /api/v1/accounting/invoices/INV-…</code>: lines,
              payments with reference, shipment status.
            </li>
            <li>
              <code>listInvoices({"{ customerId }"})</code>: a customer&apos;s
              invoices (CRM).
            </li>
            <li>
              <code>POST /api/v1/accounting/invoices</code> with{" "}
              <code>{'{ "orderId": "O-123456" }'}</code>: invoice one order (201
              new, 200 if it already had one).
            </li>
          </ul>
        </Section>

        <Section id="pdf" title="Invoice PDF (customer download)">
          <p>
            Accounting builds the PDF on the server from the stored invoice: the
            shop operator&apos;s legal details, the invoice address, lines with
            discount and VAT, VAT per rate, totals, payments and refunds.
            Storefront serves it on the customer&apos;s order page and never
            builds its own.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Storefront first checks with the signed-in session that the order
              is the customer&apos;s, then calls{" "}
              <code>getInvoicePdfForOrder({"{ orderId, customerId }"})</code>.
              Accounting checks again: another customer&apos;s order answers
              404, like an order without invoice.
            </li>
            <li>
              The invoice address is the order&apos;s delivery address (
              <code>OrderAddress</code>), the only address the shared schema
              stores per order.
            </li>
            <li>
              The issuer comes from <code>ACCOUNTING_ISSUER_NAME</code>,{" "}
              <code>ACCOUNTING_ISSUER_ADDRESS</code>,{" "}
              <code>ACCOUNTING_ISSUER_VAT_ID</code> and{" "}
              <code>ACCOUNTING_ISSUER_EMAIL</code>; without them the PDF shows
              marked sample details.
            </li>
            <li>
              Accounting staff download it from the invoice workspace or{" "}
              <code>GET /api/v1/accounting/invoices/INV-…/pdf</code> (
              <code>invoices:read</code>).
            </li>
          </ul>
          <Code>{pdfExample}</Code>
        </Section>

        <Section id="commission" title="Marketplace commission">
          <p>
            When Accounting issues the invoice, it records on each product line
            the seller and the seller&apos;s effective rate at that moment
            (Marketplace&apos;s <code>effectiveCommissionBasisPoints</code>:
            internal shops pay none). Commission = line total incl. VAT after
            its discount × rate / 10000, rounded half up; the payout to the
            seller is the line total minus the commission. The recorded amounts
            never change afterwards.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Shop-internal: commission is not part of the customer&apos;s
              invoice (<code>getInvoice</code>, <code>getInvoiceForOrder</code>)
              or the PDF.
            </li>
            <li>
              Accounting staff see it per seller on each invoice in the
              workspace, or with{" "}
              <code>GET /api/v1/accounting/invoices/INV-…/commission</code> and{" "}
              <code>GET /api/v1/accounting/commissions?sellerId=…</code> (
              <code>invoices:read</code>).
            </li>
            <li>
              Marketplace shows a seller its own commission with{" "}
              <code>listSellerCommissions(sellerId)</code> after its own
              membership check.
            </li>
            <li>
              Invoices issued before contract 2.3.0 have no recorded rate; their
              commission stays unknown and is never guessed.
            </li>
          </ul>
          <Code>{commissionExample}</Code>
        </Section>

        <Section id="errors" title="Errors">
          <p>
            Server functions return{" "}
            <code>{"{ ok: false, status, code, message }"}</code>; HTTP routes
            answer with the shared envelope{" "}
            <code>{"{ error: { code, message, fieldErrors? } }"}</code>.
          </p>
          <Table
            label="Error codes"
            head={["Status", "Code", "Meaning"]}
            rows={errors}
          />
        </Section>

        <Section id="reset" title="Reset for tests">
          <p>
            <code>POST /api/v1/accounting/reset</code> deletes every invoice
            (Accounting&apos;s own tables only), so the story can start from a
            reset. It exists only with <code>ENABLE_TEST_RESET=true</code>, the
            same switch as Admin &amp; Identity&apos;s reset, and never in
            production; elsewhere it answers 404.
          </p>
        </Section>

        <Section id="run" title="Run it locally">
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Start the shared database (<code>docker compose up -d</code>) and
              apply the migrations (<code>pnpm db:deploy</code>).
            </li>
            <li>
              <code>pnpm dev</code>, sign in with an account that has the{" "}
              <code>accountant</code> role (or set{" "}
              <code>ACCOUNTING_DEMO_MODE=&quot;true&quot;</code> locally), and
              open <code>/accounting/invoices</code>.
            </li>
            <li>
              Place an order in the shop, then approve its payment under
              &quot;Payments to approve&quot;: the invoice appears. For the
              shipment request, run Logistics&apos; service and set{" "}
              <code>LOGISTICS_API_URL</code> /{" "}
              <code>LOGISTICS_ACCOUNTING_TOKEN</code>.
            </li>
          </ol>
        </Section>

        <Section id="contracts" title="Contracts">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <a href="/docs/accounting/openapi.yaml" className={link}>
                OpenAPI of the shared-app routes
              </a>{" "}
              (<code>/api/v1/accounting</code>, 2.3.0).
            </li>
            <li>
              <a
                href={`${repo}/src/features/accounting/README.md`}
                className={link}
              >
                Feature README
              </a>{" "}
              with the data mapping, and the separate Python service and MCP
              server used for the agent work.
            </li>
          </ul>
        </Section>
      </main>
    </>
  );
}

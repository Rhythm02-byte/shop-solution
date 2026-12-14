# Accounting

## Scope and status

Owned by the Accounting team (Mamoun Mourad, Youssef Mohamed, Mohamed Aqel): invoices with German VAT for every paid order, shown to Accounting staff. Accounting never moves real money. See the [team directory](../../../docs/team-ownership.md).

Storefront owns checkout and orders and saves each order with its `Payment` in status `PENDING`. Accounting reviews and approves the payment (agreed with Storefront on PR #65): approving sets it to `CONFIRMED` and writes the one binding invoice in the shared `Invoice` and `InvoiceLine` tables in one transaction; only then is the order released to Logistics, with Accounting's shipment request (agreed in session 7). Rejecting sets the payment to `FAILED`. Storefront creates no invoice (story steps f, g, k and o).

| Part                     | Where                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shared Next.js app       | Invoice workspace [`/accounting/invoices`](../../app/accounting/invoices/page.tsx), developer docs [`/docs/accounting`](../../app/docs/accounting/page.tsx), routes `/api/v1/accounting/...`. Code in this folder. |
| Contract                 | [contract/openapi.yaml](contract/openapi.yaml) **2.3.0**, also served at `/docs/accounting/openapi.yaml`.                                                                                                          |
| Data                     | The shared database: Accounting writes `Invoice` and `InvoiceLine` and reads the order rows (see "Data and integrations").                                                                                         |
| Agent work (weeks 4 – 8) | A separate Python service with the MCP server and agents in [api/](api/README.md) (contract [api/stufe4/openapi.yaml](api/stufe4/openapi.yaml) 0.5.0, in memory). The shop does not depend on it.                  |

Decided by Accounting:

- one invoice per approved order, number `INV-` plus the order number (`O-123456` → `INV-123456`);
- a payment is approved only if it equals the order total and the order's amounts give a valid invoice; otherwise it stays pending with the reason;
- the invoice is binding: VAT per line on the line total after its stored discount, rounded half up; shipping is its own 19 % line; the invoice must equal the amount paid, otherwise nothing is written and the order is listed for the order owner;
- discounts are taken as stored (`OrderDiscountAllocation.amountMinor`), never recalculated;
- the invoice PDF is built on the server from the stored invoice, never by another module; the issuer's legal details come from `ACCOUNTING_ISSUER_*`, and the invoice address is the order's delivery address (`OrderAddress`), the only address the shared schema stores per order;
- a refund never changes the issued invoice: it is listed against it, and the payment status becomes `partially_refunded` or `refunded`. An order refunded before it was invoiced still gets its invoice;
- Marketplace commission (asked for by Marketplace, contract 2.3.0): when the invoice is issued, each product line records its seller and the seller's effective rate at that moment (Marketplace's `effectiveCommissionBasisPoints`: internal shops 0), and commission = line total incl. VAT after its discount × rate / 10000, rounded half up; payout to the seller = line total − commission. Recorded amounts never change afterwards. Invoices issued before 2.3.0 have no recorded rate: their commission stays unknown, never guessed. Commission is shop-internal: it is not on the customer's invoice or PDF.

Still open, outside Accounting:

- Logistics' service hosted where the shared app can reach it (`LOGISTICS_API_URL`, `LOGISTICS_ACCOUNTING_TOKEN`); until then the approval stands and the shipment can be requested again from the invoice;
- a dedicated permission for approving payments, if Admin & Identity wants one (today `invoices:write`);
- the rate is read from the seller when the invoice is issued (normally minutes after checkout); if Storefront later stores the rate on the order line at checkout, Accounting will record that snapshot instead;
- commission on refunded lines and the actual payout transfer (Accounting never moves money) are not decided yet;
- who resets every module for the story, and the shared test suite;
- a separate billing address on the order (Storefront and the shared schema); until then the delivery address is the invoice address;
- credit notes as their own documents need a table in the shared schema (proposed to the schema owner); until then refunds are listed on the invoice.

## Run locally

1. Start the shared database (`docker compose up -d`) and apply the migrations (`pnpm db:deploy`).
2. `pnpm dev`, sign in with an account that has the `accountant` role (Admin & Identity's test account `staff-accounting@test.local`), or set `ACCOUNTING_DEMO_MODE="true"` locally, and open `/accounting/invoices`.
3. Place an order in the shop, then approve its payment under **Payments to approve**: the invoice appears and the shipment is requested from Logistics (run Logistics' service for that).

| Variable                                                                                                     | Purpose                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                               | The shared database (invoices live there).                                                                                                                                |
| `ENABLE_TEST_RESET`                                                                                          | `true` enables `POST /api/v1/accounting/reset` (shared with Admin & Identity; never production).                                                                          |
| `ACCOUNTING_DEMO_MODE`                                                                                       | `true` opens the workspace without a login, locally. Ignored when `NODE_ENV` is `production`.                                                                             |
| `ACCOUNTING_TEST_DATABASE_URL`                                                                               | Disposable local database for the story tests (`tests/*.db.test.ts`).                                                                                                     |
| `LOGISTICS_API_URL`, `LOGISTICS_ACCOUNTING_TOKEN`                                                            | Logistics' service and Accounting's partner token for the shipment request (never commit it).                                                                             |
| `ACCOUNTING_ISSUER_NAME`, `ACCOUNTING_ISSUER_ADDRESS`, `ACCOUNTING_ISSUER_VAT_ID`, `ACCOUNTING_ISSUER_EMAIL` | The shop operator's legal details on every invoice PDF (see `.env.example` for the address format). Without `ACCOUNTING_ISSUER_NAME` the PDF shows marked sample details. |

## Public contract

[contract/openapi.yaml](contract/openapi.yaml). Money is int cents with VAT included.

| Interface                                                                                                                         | Who uses it                                                                       | What it does                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approvePayment(orderId)`, `POST /api/v1/accounting/payments/{orderId}/approve`                                                   | Accounting staff (Approve button)                                                 | Payment `CONFIRMED` + invoice in one transaction, then the shipment request to Logistics; 409 nothing pending, 422 amount or order does not add up.                                                                                               |
| `rejectPayment(orderId)`, `POST /api/v1/accounting/payments/{orderId}/reject`                                                     | Accounting staff (Reject button)                                                  | Payment `FAILED`; no invoice, no shipment.                                                                                                                                                                                                        |
| `listPaymentsToApprove()`, `GET /api/v1/accounting/payments`                                                                      | the invoice workspace                                                             | Orders whose payment waits for approval.                                                                                                                                                                                                          |
| `invoiceOrder(orderId)` from `@/features/accounting/server`                                                                       | the workspace's safety net                                                        | Invoices an order whose payment is already `CONFIRMED`; returns the existing invoice on a second call.                                                                                                                                            |
| `POST /api/v1/accounting/invoices` `{ "orderId" }`                                                                                | Accounting staff, tools                                                           | The same over HTTP: 201 new, 200 existing, 409 not paid, 422 amounts do not add up.                                                                                                                                                               |
| `getInvoiceForOrder(orderId)`, `GET /api/v1/accounting/invoices?orderId=`                                                         | Storefront's order page, step o                                                   | The invoice of one order; 404 / empty list = none (step l).                                                                                                                                                                                       |
| `getInvoice("INV-…")`, `GET /api/v1/accounting/invoices/{invoiceId}`                                                              | CRM, Storefront                                                                   | Lines, payments with reference, shipment status, checkout's VAT.                                                                                                                                                                                  |
| `getInvoicePdfForOrder({ orderId, customerId })` from `@/features/accounting/server`                                              | Storefront's order page (customer download)                                       | The invoice as a PDF (`{ invoiceId, fileName, contentType, bytes }`). Call it after checking with the session that the order is the customer's; Accounting checks again and answers 404 for another customer's order or an order without invoice. |
| `getInvoicePdf("INV-…")`, `GET /api/v1/accounting/invoices/{invoiceId}/pdf`                                                       | Accounting staff (Download PDF)                                                   | The same PDF by invoice number, as a download (`invoices:read`).                                                                                                                                                                                  |
| `listSellerCommissions(sellerId)` from `@/features/accounting/server`; staff route `GET /api/v1/accounting/commissions?sellerId=` | Marketplace's seller dashboard (after its own membership check), Accounting staff | One seller's lines with sales, rate, commission and payout, newest invoice first, plus totals per currency.                                                                                                                                       |
| `getInvoiceCommission("INV-…")`, `GET /api/v1/accounting/invoices/{invoiceId}/commission`                                         | Accounting staff (invoice workspace)                                              | The commission on one invoice, per line and per seller; `linesWithoutRate` counts lines invoiced before 2.3.0.                                                                                                                                    |
| `listInvoices({ customerId, paymentStatus })`                                                                                     | CRM, Analytics                                                                    | Invoice summaries.                                                                                                                                                                                                                                |
| `invoicePaidOrders()`                                                                                                             | the invoice workspace                                                             | Safety net: invoices every paid order without an invoice; lists the ones that cannot be invoiced, with the reason.                                                                                                                                |
| `POST /api/v1/accounting/reset`                                                                                                   | story reset, tests                                                                | Deletes every invoice; only with `ENABLE_TEST_RESET=true`, never in production.                                                                                                                                                                   |
| `includedVatMinor`, `invoiceNumberFor`, types from `@/features/accounting`                                                        | Storefront                                                                        | Client-safe: the VAT rule and the invoice number.                                                                                                                                                                                                 |

**Authorization.** The workspace and routes use Admin & Identity's `checkShopPermission`: viewing needs `invoices:read`, creating needs `invoices:write`. Staff get both through the `accountant` role (granted on `/admin/users`, see the [permission catalogue](../admin-identity/README.md#permission-catalogue)); customers never hold them. `invoiceOrder` is a server function for Storefront's own server code.

**Errors.** The shared envelope `{ "error": { "code", "message", "fieldErrors"? } }`.

| HTTP      | Code                                                        | When                                                          |
| --------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| 422       | `DISCOUNT_NOT_ALLOCATED`, `TOTAL_MISMATCH`, `INVALID_ORDER` | The stored order does not add up; nothing is written          |
| 422       | `VALIDATION_ERROR`                                          | Invalid request                                               |
| 409       | `NOT_PAID`                                                  | No confirmed payment for the order's total yet                |
| 404       | `NOT_FOUND`                                                 | Unknown order or invoice; the reset outside test environments |
| 401 / 403 | `UNAUTHENTICATED` / `FORBIDDEN`                             | Not signed in, or without `invoices:read` / `invoices:write`  |
| 503       | `ACCOUNTING_UNAVAILABLE`, `IDENTITY_UNAVAILABLE`            | The database or the login check cannot be reached             |

## Data and integrations

Accounting writes `Invoice` and `InvoiceLine` and approves payments (`Payment.status`, `Payment.confirmedAt`) ([canonical shop schema](../../../prisma/schema.prisma)). Schema change in 2.3.0: `InvoiceLine` gains `sellerId`, `commissionBasisPoints` and `commissionMinor` (nullable, Accounting's own table; migration `20261214163033_accounting_invoice_line_commission`).

| Invoice                                                                                                            | Built from                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Invoice` (`number`, `netMinor`, `taxMinor`, `grossMinor`), one per order                                          | `Order` (`id`, `currency`, `shippingMinor`, `discountTotalMinor`, `grandTotalMinor`)                                                                                                        |
| one `InvoiceLine` per order line (`orderLineId`, `description`, `quantity`, `taxRateBasisPoints`, net, VAT, gross) | `OrderLine` (`productName`, `variantLabel`, `quantity`, `unitPriceMinor`, `taxRateBasisPoints`) minus `OrderDiscountAllocation.amountMinor`                                                 |
| shipping line (`orderLineId` null, 19 %)                                                                           | `Order.shippingMinor` minus `OrderDiscount.shippingMinor`, `ShippingMethod.name`                                                                                                            |
| payment approval (Accounting sets `status` and `confirmedAt`; the only change outside its own tables)              | `Payment` `PENDING` → `CONFIRMED` (approve) or `FAILED` (reject)                                                                                                                            |
| payment status and references (shown)                                                                              | `Payment` with status `CONFIRMED`, minus `Refund`                                                                                                                                           |
| invoice PDF: invoice address, order date, seller per line, refunds                                                 | `OrderAddress`, `Order.placedAt`, `OrderLine.sellerDisplayName`, `Refund` (`amountMinor`, `recordedAt`, `reason`)                                                                           |
| commission per product line (`sellerId`, `commissionBasisPoints`, `commissionMinor`)                               | `OrderLine.offerItem.offer.seller` (`id`, `classification`, `commissionBasisPoints`) through Marketplace's `effectiveCommissionBasisPoints`; seller name from `OrderLine.sellerDisplayName` |
| shipment request to Logistics                                                                                      | `OrderAddress`, `ShippingMethod.id`, `Order.customerId`, the payment reference                                                                                                              |
| shipment status (shown)                                                                                            | `Shipment.status` (Logistics)                                                                                                                                                               |
| checkout's VAT (shown when different)                                                                              | `Order.taxTotalMinor`                                                                                                                                                                       |

| Depends on       | For                                           |
| ---------------- | --------------------------------------------- |
| Storefront       | The saved order and its pending payment       |
| Marketing        | The stored discount allocations, via checkout |
| Admin & Identity | Sessions and the `invoices:*` permissions     |
| Logistics        | Shipments after approval, and their status    |
| Marketplace      | The seller of each order line and its rate    |

Consumers are Storefront, CRM and Analytics (invoice reads) and Marketplace (a seller's commission).

## Verification

| Command                                                        | Covers                                                                                                                                                                            |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test` (`src/features/accounting/tests/`)                 | VAT rules and story numbers, the invoice service with a fake database, the invoice PDF, the routes, the permission check                                                          |
| `ACCOUNTING_TEST_DATABASE_URL=<local db> pnpm test accounting` | Payment approval, the customer's invoice PDF, refunds, Marketplace commission, story steps f, g, k, l, o and the story in order from a reset, against PostgreSQL (`*.db.test.ts`) |
| `pnpm lint`, `pnpm typecheck`                                  | The Next.js part                                                                                                                                                                  |
| `python -m pytest` (from `api/`; not in CI)                    | The separate Python service used for the agent work                                                                                                                               |

Known limits:

- commission is recorded at invoicing, not at checkout (see "Still open"); invoices issued before 2.3.0 show it as unknown;
- credit notes for returns exist only in the Python service, not yet in the shared database; the shared app lists refunds on the invoice;
- the invoice PDF uses the standard Helvetica font, so characters outside Western European ones print as `?`.

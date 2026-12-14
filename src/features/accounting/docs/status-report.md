# Status report: Accounting (session 11)

As of 2026-12-14. Team: Mamoun Mourad, Youssef Mohamed, Mohammad Aqel. Merged: #65 (invoices from the shared database), #72 (payment approval), #80 (invoice PDF, refunds, CRM tables restored). Open: branch `feat/accounting/seller-commission` (Marketplace commission, asked for by Marketplace). Contract [`contract/openapi.yaml`](../contract/openapi.yaml) 2.3.0. Details: [README](../README.md).

## Our part of the story

| Step                      | Accounting's part                                                                                                                                                                     | State                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a Login                   | `/accounting/invoices` and the `/api/v1/accounting` routes use the shared login; `invoices:read` / `invoices:write` (roles `accountant`, `accounting_staff`).                         | **Works.**                                                                                                                                                   |
| f Purchase                | Storefront saves the order with its payment `PENDING`. Accounting approves it: payment `CONFIRMED` and the invoice written in one transaction.                                        | **Works** from the shop's product pages (tested 14 Dec).                                                                                                     |
| g Shipping                | After approval Accounting requests the shipment from Logistics (`POST /shipments`).                                                                                                   | **Works** with Logistics' service running. The shipment is not in the shared `Shipment` table, so the staff invoice shows "No shipment yet".                 |
| k Promotion               | Marketing's stored discount is on the invoice line; VAT per line after the discount, rounded half up.                                                                                 | **Works.**                                                                                                                                                   |
| l Too many items / reject | A failed purchase gets no invoice; a rejected payment becomes `FAILED`, with no invoice and no shipment.                                                                              | **Works.**                                                                                                                                                   |
| o Invoices and payments   | The customer's invoices, payments and the PDF (`getInvoiceForOrder`, `getInvoicePdfForOrder`).                                                                                        | **Works in Accounting.** Storefront's order page shows the invoice; its "Download invoice (PDF)" button is still disabled (not yet connected to our export). |
| Commission (Marketplace)  | When the invoice is issued, each product line records its seller's effective rate (internal shops 0) and the commission; staff see commission and payout per seller on every invoice. | **Works** on `feat/accounting/seller-commission` (tested 14 Dec: 10 %, 12 % and an internal shop on one invoice).                                            |
| Reset                     | `POST /api/v1/accounting/reset` deletes every invoice (`ENABLE_TEST_RESET=true`, never production).                                                                                   | **Works.** Not yet part of one class-wide reset command.                                                                                                     |

## Gaps, with their owner

| Gap                                                                                       | Owner                       | State                                                                                                                         |
| ----------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Seller commission was not calculated                                                      | Accounting                  | Fixed on `feat/accounting/seller-commission` (contract 2.3.0, migration `20261214163033_accounting_invoice_line_commission`). |
| The rate is read when the invoice is issued, not stored on the order line at checkout     | Storefront, then Accounting | Open, small: if Storefront stores the rate on the order line, Accounting records that snapshot instead.                       |
| Sellers cannot see their commission yet                                                   | Marketplace                 | Open: `listSellerCommissions(sellerId)` is ready for the seller dashboard.                                                    |
| The customer's PDF button on the order page is disabled                                   | Storefront                  | Open: connect it to `getInvoicePdfForOrder` (merged in #80).                                                                  |
| Shipments created by Logistics are not in the shared `Shipment` table                     | Logistics                   | Open: the invoice cannot show the shipment.                                                                                   |
| No separate billing address; no table for credit notes; commission on refunds not decided | Storefront / schema owner   | Open: needs schema changes. The PDF uses the delivery address; refunds are listed on the invoice.                             |
| One class-wide reset command and the owner of the shared suite                            | class                       | Open.                                                                                                                         |

## Tests actually run (2026-12-14)

| Command                                                              | Result                                                                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `pnpm test` (Accounting)                                             | 131 passed, 29 skipped (the database tests)                                                                            |
| `ACCOUNTING_TEST_DATABASE_URL=<local db> pnpm test accounting`       | 160 passed: payment approval, story steps f, k, l, o, the story from a reset, the PDF, refunds, Marketplace commission |
| `pnpm test` (whole repository, every `*_TEST_DATABASE_URL` set)      | 107 files, 1,034 passed, 0 failed, 0 skipped                                                                           |
| `pnpm typecheck`, `pnpm lint`, `prettier --check`, `pnpm docs:check` | pass                                                                                                                   |

## What we need from other teams

1. Marketplace: show `listSellerCommissions(sellerId)` on the seller dashboard, and review the commission rule.
2. Storefront: connect the PDF button to `getInvoicePdfForOrder`; optionally store the seller's rate on the order line at checkout.
3. Logistics: write the shipment into the shared `Shipment` table.
4. Class: decide who owns the shared reset command and the shared test suite.

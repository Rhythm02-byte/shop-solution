# CRM

## Scope and status

Team CRM owns support questions/tickets, staff replies, internal customer notes,
received-event references and customer profile content. This shared-app port
covers the CRM contribution to exercise steps h/i and the local support screens.
Failed-purchase reports and replies work with customer-supplied references.
Storefront verification of these references is pending.
This branch is an implementation for review, not a completed shared a-o story.

[Integration acceptance criteria](docs/integration-spec.md) ·
[Verification and blockers](docs/verification.md) · [OpenAPI](api/openapi.yaml) · [Changelog](api/CHANGELOG.md)

## Native authentication and ownership

CRM uses Admin & Identity's public `resolveShopCustomer` and
`checkShopPermission` server operations. The existing `/login` is the only login.
Identity resolves canonical `Customer.userId`; CRM does not create accounts,
Customer rows or identity bindings. An account without a binding sees a clear
unavailable-profile state. CRM never treats an email match as customer identity.

Customers can create and read questions and replies for their own trusted
Customer ID. Staff need live `tickets:read`, `tickets:write`, `tickets:reply` and
`customers:read` as applicable. Internal notes require `customer_notes:write`
for writes and `customers:read` for reads; they never appear in customer-visible
history. Reply/note authors come from the verified session. Grant/session changes
apply on the next operation; identity outages deny access.

Admin & Identity's `20261130120000_admin_identity_crm_ticket_permissions`
migration grants the three ticket permissions to `crm_staff`. CRM checks live
permissions, and Identity handles role assignment. The new read-only binding
export requires **Admin & Identity review** alongside the two approving reviews.

## Public server operations

Import from `@/features/crm/server`. Each operation accepts request `Headers`,
validates input and checks access internally; callers cannot supply an actor.

| Operation             | Arguments after headers                                                | Result / access                                                                 |
| --------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `searchCrmCustomers`  | `{ q, limit?, offset? }`                                               | Customer summaries; `customers:read`                                            |
| `getCrmCustomer`      | `customerId`                                                           | Canonical profile summary; own customer or `customers:read`                     |
| `createSupportTicket` | `customerId`, `{ kind, body, orderId }` or `{ kind, body, attemptId }` | Persisted ticket; own customer or `tickets:write`                               |
| `listCustomerTickets` | `customerId`, `{ limit?, offset? }`                                    | Oldest-first tickets; own customer or `tickets:read`                            |
| `getSupportTicket`    | `ticketId`                                                             | One ticket with customer scope check                                            |
| `createSupportReply`  | `ticketId`, `{ body }`                                                 | Persisted reply; `tickets:reply` only                                           |
| `listSupportReplies`  | `ticketId`, `{ limit?, offset? }`                                      | Oldest-first replies with customer scope check                                  |
| `listCustomerHistory` | `customerId`, `{ limit?, offset? }`                                    | Verified event references and support history; own customer or `customers:read` |
| `addCustomerNote`     | `customerId`, `{ body }`                                               | Internal note; `customer_notes:write` only                                      |
| `listCustomerNotes`   | `customerId`, `{ limit?, offset? }`                                    | Internal notes; `customers:read` only                                           |

Lists return arrays, paginated by `limit` (default 20, maximum 100) and `offset`
(default 0). JSON routes live under `/api/v1/crm` and use `{ data }` or
`{ error: { code, message } }`. Invalid input is 400; no session 401; denied access
403; missing records 404; invalid owner response 502; unavailable owner 503.
Custom writes require an exact same-origin `Origin`; responses are private/no-store.
See the machine-readable contract for exact fields and examples.

## Screens and setup

- `/crm`: latest unanswered tickets for support staff, plus customer search.
- `/crm/customers/<customerId>`: questions, chronological history and internal notes.
- `/crm/tickets/<ticketId>`: question context, replies and staff reply form.
- `/account/support`: own questions and answers, using the trusted session binding.

Install using the repository's frozen lockfile. Apply migrations to the intended
local database with `pnpm db:deploy`. Use the existing shared signup/login. Customer
provisioning and staff assignment belong to Identity; do not grant roles through
public signup. A missing binding is not silently provisioned by CRM.

CRM calls Storefront's server-only `listCustomerOrderSummaries` after checking
customer access. Storefront returns up to 100 orders. CRM checks the order again
when saving a question. The picker uses each purchased `offerItemId` to match
the thumbnail in Marketplace's public catalog, with a placeholder for missing
images. Storefront PR #74 and the restored Prisma CRM models are in the shared
base. This change adds no tables or migrations.

Storefront's `/account/support?reportType=failed_purchase&attemptId=ATTEMPT_ID`
link selects **Failed purchase** and prefills the reference. The reference stays
in the link when the customer needs to sign in first.

CRM currently saves well-formed references without checking them in Storefront.
When the lookup is ready, restore the call in `server/support-context.ts` and
configure `CRM_STOREFRONT_ATTEMPT_LOOKUP_URL` (the complete endpoint URL) and
`CRM_STOREFRONT_ATTEMPT_LOOKUP_TOKEN`.
CRM sends a server-side `GET` with `customerId`, `attemptId` and a bearer token.
A confirmed failure returns `200` with
`{ data: { customerId, attemptId, status: "failed" } }`. An unknown or foreign
reference returns `404` with `{ error: { code: "ATTEMPT_NOT_FOUND" } }`.
Missing configuration or an unavailable lookup yields `503` from CRM.
Storefront's current simulation route creates a link but cannot verify it.
The CRM browser suite saves a report and reads back the staff reply with the
lookup disabled.

## MCP

`/api/mcp/crm` exposes ten tools for customer search, tickets, replies, history
and internal notes. It uses the native Better Auth cookie and the same public
services as the UI/API. There are no actor, author or token tool arguments.
Credentials are captured per request, never kept in global model state. POST and
DELETE require the exact app `Origin`; external clients must send it explicitly.
Read/write annotations identify mutations. Tool failures return safe domain
errors. Native session and grant checks run again when each tool executes.

## Data and migration impact

CRM writes only `crm_support_ticket`, `crm_support_reply`, `crm_customer_note`
and `crm_received_event`. Tickets/notes reference canonical Customer records;
replies/notes reference canonical users. The new forward migration preserves
all earlier migrations and existing commerce/auth data. This is a fresh port;
no automatic migration of IDs or records from the separate CRM database occurs.

History combines Storefront order placement times, received shipment events for
those orders, questions and replies. Each order appears once, including purchases
without a sale event. Existing sale event references are retained when present.
The history sorts UTC timestamps and then record IDs. Internal notes stay private.

## Local order-support demo

Use a disposable PostgreSQL database with a public catalog item that has stock.
Set `DATABASE_URL`, `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` locally.
Run `pnpm db:deploy`, then `pnpm dev`. Use a customer and a staff account
with the `crm_staff` role.

1. Sign in as the customer and complete checkout with a catalog item. Confirm
   the order appears in **My orders**.
2. Open **Support**, select the order and save a question. If the catalog has
   a photo for that variant, its thumbnail appears in the picker.
3. In a separate browser profile, sign in as staff and open `/crm`.
   Open the question in **Unanswered messages** and reply. Return to the queue
   and check that the question is gone.
4. Open the customer's CRM workspace and verify that the history lists the
   purchase, question and reply in that order. Refresh the customer's support
   page and check that the reply is visible.

## Tests and reset

```sh
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
pnpm test:crm
```

Run `CRM_TEST_DATABASE_URL=<migrated-disposable-test-database> pnpm test:crm:e2e`
after a production build and Chromium setup. The suite uses real Storefront
orders and native sessions. Use the instructions above for the manual demo.

`pnpm test:crm:reset` clears only the four CRM tables in
`CRM_TEST_DATABASE_URL`. It rejects development/non-test targets and never resets
shared users, customers, orders, roles or migration history. Coordinate other
owners' resets separately. Do not run concurrent suites against this same database.

Affected consumers/reviewers: Admin & Identity (binding, grants, canonical FKs),
Storefront (customer support links, order lookup), Logistics (event
handoff), shared schema maintainer and the two independent review groups.

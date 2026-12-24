# Marketing

## Scope and status

Owned by the Marketing team: campaigns, newsletters, discounts and promotional pages
([team directory](../../../docs/team-ownership.md)).

Today: automatic promotions, discount codes (including free shipping), newsletter double opt-in and consent status,
subscriber and campaign back office, email templates, tracking, reports and A/B experiments.

Storefront owns persisted checkout discounts and order events. Marketing reads the saved amounts and allocations.
Real checkout event delivery remains to be agreed with Storefront.

Depends on the shared catalog (the products and categories a promotion targets) and on Admin & Identity (the shared
login and the `promotions:read` / `promotions:write` permissions).

## Run locally

1. `pnpm install`, then `pnpm db:deploy` against a disposable local database ([prisma/README.md](../../../prisma/README.md)).
2. Set the Marketing variables from `.env.example`:
   - `MARKETING_AUTH_MODE`: `identity` (default) or `local`;
   - `MARKETING_MANAGER_EMAILS` (local mode only);
   - `MARKETING_RESET_ENABLED`, `MARKETING_RESET_TOKEN` (local test setup only; reset is always off in a production
     build).
3. `pnpm dev`, then open `/marketing/codes` or `/marketing/promotions`.

A promotion can only target products that exist in the shared `product` table.

### Authorization

- `identity` (default): the shared shop login. Marketing calls Admin & Identity's
  `checkShopPermission(headers, permission)`: reading (promotion list and detail, the screen, the outbox) needs
  `promotions:read`; creating, changing and deactivating, and the MCP endpoint, need `promotions:write`. The roles
  `marketing_manager` and `marketing_staff` have both; an admin grants them on `/admin/users`.
- `local`: a Better Auth session in this app whose email is in `MARKETING_MANAGER_EMAILS`, for local runs and tests.

The check runs on the server for every back-office request and for the screen.

## Public contract

Developer docs: `/docs/marketing` on the running site (source in `docs/` and `components/docs/`). Contract:
[api/openapi.yaml](api/openapi.yaml) (0.18.0), also served at `/docs/marketing/openapi.yaml` and `/docs/marketing/openapi.json`; changelog:
[api/CHANGELOG.md](api/CHANGELOG.md). Base path
`/api/v1/marketing`. Success is `{ "data": ... }`, errors are `{ "error": { "code", "message", "fieldErrors"? } }`.
Money is a decimal with 2 places plus `currency` (`59.90`, `"EUR"`) on the wire.

| Operation                                                                                                                                                                       | Who calls it                        | Auth                                         | Main errors                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /promotions`, `GET /promotions`, `GET/PATCH /promotions/{id}`, `POST /promotions/{id}/deactivate`                                                                         | Marketing back office               | marketing manager                            | 400 `invalid_input` / `invalid_id`, 401, 403, 404 `promotion_not_found`, 503 `identity_unavailable` |
| `POST /discounts/codes`, `GET /discounts/codes`, `GET/PATCH /discounts/codes/{id}`, `POST /discounts/codes/{id}/deactivate`                                                     | Marketing back office               | marketing manager                            | 400, 401, 403, 404 `code_not_found`, 409 `code_already_exists`, 503                                 |
| `POST /experiments`, `GET /experiments`                                                                                                                                         | Marketing back office               | marketing manager                            | 400, 401, 403, 503                                                                                  |
| `GET /experiments/{id}/assignment`, `POST /experiments/{id}/conversions`                                                                                                        | shop pages                          | public                                       | 400, 404                                                                                            |
| `GET /newsletter/subscribers`, `GET /newsletter/subscribers/export`                                                                                                             | Marketing back office               | marketing manager                            | 401, 403, 503                                                                                       |
| `POST/GET /campaigns`, `GET/PATCH /campaigns/{id}`, `POST /campaigns/{id}/send`, `POST/DELETE /campaigns/{id}/schedule`, `POST /campaigns/send-due`, `POST /campaigns/ai-draft` | Marketing back office               | marketing manager                            | 400, 401, 403, 404, 409, 503                                                                        |
| `POST /events`                                                                                                                                                                  | Storefront checkout                 | shared customer session for persisted orders | 400, 429, 503                                                                                       |
| `GET /m/c/{campaignId}`                                                                                                                                                         | links in emails                     | public                                       | 429, 503                                                                                            |
| `GET /orders/{orderId}/discounts`                                                                                                                                               | Marketing back office               | marketing manager                            | 400, 401, 403, 404, 503                                                                             |
| `GET /campaigns/reports`, `GET /campaigns/reports/export`, `GET /campaigns/{id}/report`, `PUT /campaigns/{id}/cost`                                                             | Marketing back office               | marketing manager                            | 400, 401, 403, 404, 503                                                                             |
| `GET /kpis`                                                                                                                                                                     | Admin dashboard, Marketing overview | `promotions:read`                            | 401, 403, 503                                                                                       |
| `GET /promotions/active`                                                                                                                                                        | Storefront                          | public                                       | none                                                                                                |
| `POST /discounts/validate`                                                                                                                                                      | Storefront checkout                 | public                                       | 400                                                                                                 |
| `POST /newsletter/subscribe`                                                                                                                                                    | Storefront footer                   | public (session optional)                    | 400, 429, 503                                                                                       |
| `GET /newsletter/confirm`, `GET /newsletter/unsubscribe`                                                                                                                        | links in emails                     | public (token)                               | none: 303 to `/newsletter/result`                                                                   |
| `GET /newsletter/outbox`                                                                                                                                                        | Marketing back office               | marketing manager                            | 400, 401, 403, 503                                                                                  |
| `POST /reset`                                                                                                                                                                   | local tests                         | local only; optional token                   | 401, 404                                                                                            |

Server code in other features imports from `@/features/marketing/server`: `validateDiscount(cart)`,
`listPublicActivePromotions(now)` and `subscribeToNewsletter(body, headers)` (same rules as the HTTP route; throws a
`ZodError` for an invalid email). The same promotion operations are also available to AI agents at
`/api/mcp/marketing` (manager login; no reset or delete). Browser requests with an Origin header must use the
shop's origin. Set `MARKETING_MCP_READ_ONLY=true` to offer only the tools
that read (`list_active_promotions`, `list_promotions`, `check_cart_discount`), so an agent cannot change data.

Optional `shippingCost` in validation allows a free-shipping code to compete with item discounts. The response's
`shippingDiscount` stays separate from `discountTotal`. `GET /orders/{orderId}/discounts` returns the persisted
code and per-line allocations to authorized Marketing staff. Trusted server callers can use
`getOrderDiscounts(orderId)` after their own order-access checks. `GET /newsletter/status?email=` requires
`promotions:read` and returns the current consent status without tokens or history.

### Public tracking and event delivery

Campaign links accept an optional same-origin destination in the query parameter to. They default to the shop home page.
A new click receives a fresh token for seven days; a campaign code has priority when the saved order is attributed.
Authorized events are processed once per CloudEvents source and id. Repeat order deliveries are also idempotent by order ID.
The browser must have the owning customer's session for a persisted order; other requests are acknowledged
without recording events. Service-to-service delivery is subject to the Storefront integration agreement.
Cancellation status comes from the stored order.

Public tracking, event and newsletter subscription endpoints use shared, atomic PostgreSQL counters per minute.

| Operation               | Requests per minute |
| ----------------------- | ------------------: |
| Campaign click          |                  30 |
| Experiment assignment   |                 120 |
| Experiment conversion   |                  30 |
| Order event             |                  60 |
| Newsletter subscription |                  30 |

The client bucket uses the Vercel-provided client IP, hashed for storage. Other deployments share a bucket per operation
because forwarding headers are untrusted there. A blocked request gets HTTP 429 with Retry-After (seconds).
A counter database failure returns 503. Expired counters are cleaned up as requests arrive.
The limits reduce abuse across app instances, while an attacker controlling multiple IPs can still influence public analytics.
See [Vercel request headers](https://vercel.com/docs/headers/request-headers).

### Scheduled campaigns

The campaign status and outbox writes share a transaction. The worker polls every second, handles overdue campaigns after
downtime, and retries failed sends on the next poll. Start it beside the local app (same DATABASE_URL and BETTER_AUTH_URL).

```sh
node --env-file-if-exists=.env --conditions=react-server --import tsx src/features/marketing/server/campaign-worker.ts
```

For a serverless deployment, a scheduler can call GET /api/v1/marketing/campaigns/send-due with Authorization: Bearer <MARKETING_SCHEDULER_TOKEN>.
Set that token in the server environment and configure the scheduler to call the route at the desired interval.
The route is disabled until a token is configured. Managers can still use POST /campaigns/send-due through the existing shared login.
Shared deployment scheduling remains a deployment-owner configuration task.

### Integration handoff

The breakdown endpoint is documented above for Marketplace and Accounting. Marketing's reporting uses the saved order totals.

**Admin & Identity: key numbers.** `GET /api/v1/marketing/kpis` returns `activeCodes`, `redemptionsLast7Days`,
`confirmedSubscribers` and `campaignRevenueLast30Days` (EUR). The caller needs a shop login with `promotions:read`.
A page inside this app does not need HTTP: check the permission, then call `getKpis()` from
`@/features/marketing/server`. Field meanings: `/docs/marketing/kpis`.

Status on 2026-12-24 (MAR-35): **blocked, nothing reads these numbers yet.** Marketing's side is ready, but the shared app
has no page to show them: Admin & Identity has only `/admin/users`, and Analytics & Reporting is still a scaffold.
Unblocked when one of the two teams adds a dashboard and calls `getKpis()`.

### Return on investment (ROI)

Per campaign: order value before the discount, minus discounts, minus refunds, compared with the cost a manager enters
(`PUT /campaigns/{id}/cost`). Saved order totals are already after the discount, so the discount is taken off once.

| Number   | Source                                                                       |
| -------- | ---------------------------------------------------------------------------- |
| Revenue  | Accounting's invoice total if the order has an invoice, else the order total |
| Refunds  | Accounting's refund records                                                  |
| Discount | the saved order                                                              |
| Cost     | entered by a Marketing manager                                               |

`invoicedOrders` says how many orders use Accounting's total. Limits: product purchase prices are not in the shop, so
ROI compares revenue with cost and is not profit. Amounts include VAT and shipping.

**Accounting: proposed data source (MAR-35), not agreed yet.** Marketing proposes the table above: Accounting's figures
come first, and the saved order total is used only until an invoice exists. Marketing reads `invoice`, `refund` and
`payment` and never writes them. Accounting still has to confirm that:

- the invoice's gross total and the refund records are the right figures to use;
- orders with only failed payments should not count as revenue;
- Marketing may read these tables directly, or should call a function from `@/features/accounting/server` instead.

## Data and integrations

Marketing uses the shared shop schema ([docs/commerce/README.md](../../../docs/commerce/README.md), "Pricing and
campaigns"). Its own tables are `newsletter_subscriber`, `marketing_outbox_email`, `marketing_consent_event`,
`marketing_experiment`, `marketing_experiment_visitor`,
`marketing_campaign`, `marketing_campaign_click`, `marketing_attribution`, `marketing_received_event` and `marketing_rate_limit`. It also writes the shared `campaign` table.

| Table                                     | Marketing                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| `promotion`                               | writes automatic promotions (`automatic = true`); reads the promotion behind a code |
| `promotion_product`, `promotion_category` | writes a promotion's scope (foreign keys to the catalog)                            |
| `discount_code`                           | writes codes, each with its own promotion (`automatic = false`); reads (validate)   |
| `order_discount`                          | reads only: counts a code's applied, non-reversed uses on non-cancelled orders      |
| `order_discount_allocation`               | reads only: per-line discount breakdown                                             |
| `invoice`, `payment`, `refund`            | reads only: invoice totals and refunds of credited orders, for the ROI              |
| `product`, `category`                     | reads ids only                                                                      |
| `newsletter_subscriber`                   | owns: one row per email; `customerId` set when a signed-in customer subscribes      |
| `marketing_outbox_email`                  | owns: stored confirmation and campaign emails, plain text and HTML                  |
| `marketing_consent_event`                 | owns: accepted subscription, confirmation and unsubscribe history                   |
| `marketing_received_event`                | owns: unique CloudEvents source and event ID receipts                               |
| `marketing_rate_limit`                    | owns: expiring public request counters                                              |
| `customer`                                | reads the signed-in customer's id (via Admin & Identity's `resolveShopCustomer`)    |

Money: cents and basis points in the database, decimals in the API. The conversion is exact; a value with more than
2 decimal places is rejected, never rounded. Discounts are rounded half up per line before summing.

Additive schema changes in the remaining migration review:

- 20261220130830_marketing_consent_email_templates
- 20261220150733_marketing_public_rate_limit
- 20261220151457_marketing_event_receipts
- 20261224203819_marketing_campaign_cost (nullable `costMinor` on `marketing_campaign`)

Newsletter emails are stored in `marketing_outbox_email`; their links start with `BETTER_AUTH_URL` (the
shop's public address). A manager reads them with `GET /newsletter/outbox`. Legacy messages retain plain text and
a null HTML alternative. The consent-history migration adds a separate Marketing table and nullable source and
HTML fields for existing records.

`POST /reset` touches only Marketing's rows. A promotion or code that an order already used is deactivated instead of
deleted.

## Verification

- Module tests: `pnpm test src/features/marketing`.
- System test for promotions and validation (needs the app with `MARKETING_AUTH_MODE=local`,
  `MARKETING_MANAGER_EMAILS=manager@shop.test`, `MARKETING_RESET_ENABLED=true` and a disposable database):
  `BASE_URL=http://localhost:3000 DATABASE_URL=<same db> MARKETING_RESET_TOKEN=<token> node src/features/marketing/tests/system/steps-j-k.mjs`.
  It adds stand-in catalog rows (M1, M2) to the disposable test database.
- Data checks: `MARKETING_TEST_DATABASE_URL=<disposable local db> pnpm test src/features/marketing/tests/report-reconciliation.db.test.ts`
  seeds orders for every special case (cancelled, refunded, rejected payment, not invoiced, other currency, older than
  30 days) and compares reports, ROI and key numbers with separately written SQL. The rows are removed afterwards.
- Reports in the browser: the same variable plus `MARKETING_E2E=1`, then
  `pnpm test:e2e tests/e2e/marketing-reports.spec.ts`.
- UI test: `MARKETING_E2E=1 pnpm test:e2e tests/e2e/marketing-promotions.spec.ts` with the same app settings. Skipped in
  CI, which has no database.
- Back-office journeys: `MARKETING_E2E=1 pnpm test:e2e tests/e2e/marketing-backoffice.spec.ts` against a disposable
  database. Covers code validation, creation and deactivation, empty/error states, newsletter confirmation,
  subscriber search, CSV export and unsubscribe.

### Demo and complete browser journey

The public form lives at /newsletter/signup, with an iframe integration example at /newsletter/demo.
The demo checkout at /marketing/demo/checkout (development by default; DEMO_CHECKOUT_ENABLED controls access)
validates a sample cart and can send CloudEvents for a saved test order. Use it to demonstrate the request and response.

Five-minute demo: create a discount code, edit its value or limit, validate it on the demo checkout,
subscribe and confirm via the outbox, send a campaign and follow its tracked link, then open reports. For order attribution use the full browser journey against the disposable database. Run the
Marketing worker to demonstrate automatic scheduling and cancellation.

With the app and worker running against the same disposable local PostgreSQL, run

```sh
MARKETING_E2E=1 MARKETING_WORKER_TEST=1 MARKETING_TEST_DATABASE_URL=<disposable-local-db> PLAYWRIGHT_BASE_URL=http://localhost:3000 pnpm test:e2e tests/e2e/marketing-backoffice.spec.ts
```

The full journey checks create/edit, subscription and confirmation, campaign send and duplicate send,
outbox open and link tracking, a persisted test order with an allocated discount, idempotent event delivery,
redemption limits, campaign report revenue, cancellation and limit release. The fixture supplies the Storefront-owned order
in the disposable database. Browser tests requiring a database remain opt-in in the current repository CI.

### Migration coverage (Linear Marketing Module)

- Merged main: MAR-5/6/7 (shared app, discount and newsletter data), MAR-12 (shared login), MAR-13/21 (discount validation and promotions),
  MAR-10/14 (newsletter sign-up and confirmation).
- Rebased PR #96: Marketing MCP read-only configuration. It remains a separate review branch.
- Rebased PR #106 and remaining local work: MAR-5/7 (health endpoint, campaign and outbox data), MAR-9/16 (discount code management), MAR-11/15/17/19/27
  (order event receipts, tracked links, redemption and attribution), MAR-18 (subscriber list, CSV and embeddable signup),
  MAR-20 (demo checkout), MAR-22/24/26 (campaign editor, outbox, automated scheduled sends), MAR-23/28
  (campaign reports), MAR-25 (free shipping and breakdown), MAR-29 (discount rules and rounding),
  MAR-30/34 (consent history and email templates),
  MAR-38 (AI copy suggestions) and MAR-33/36 (Marketing-side integration fixture and browser journey).
- PR #106 also includes the experiment implementation for MAR-37/40/41 (assignment, UI and conversions). The unit suite
  checks stable assignment and the distribution of 1,000 visitors. The browser test for MAR-37/41 creates an experiment, checks
  both variants in separate browsers, reloads the same visitor, repeats conversion and verifies the counts.
- External coordination: MAR-8/20/33/35/52 still need the Storefront event delivery and cross-team handoff or real service runs.
  The deployment scheduler must be connected by the deployment owner. MAR-32's MVP tag and MAR-36's database CI require repository coordination.
- MAR-31: `GET /kpis` and the overview page `/marketing`.
- MAR-39: ROI per campaign with the entered cost, Accounting's invoices and refunds.
- MAR-43: ROI, cost field and an Accounting-data label on `/marketing/reports`.
- MAR-47: CSV export of the reports and charts on the report screens.
- MAR-51: report numbers reconciled with raw orders (`report-reconciliation.db.test.ts`); orders with a rejected payment no longer count.
- MAR-35: KPI hand-off documented with its blocker; the ROI data source is proposed to Accounting and waits for their answer.
- Remaining backlog in Linear includes CRM/audience/saved segments (MAR-42/46),
  audit log (MAR-44), experiment winner threshold (MAR-45), polish, documentation, and final presentation (MAR-48/49/50/52/53).
  These were not implemented in the verified GitLab main.

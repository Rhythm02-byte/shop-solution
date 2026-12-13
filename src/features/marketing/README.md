# Marketing

## Scope and status

Owned by the Marketing team: campaigns, newsletters, discounts and promotional pages
([team directory](../../../docs/team-ownership.md)).

Today: automatic promotions (create, change, deactivate, list), discount validation at checkout and newsletter sign-up
with double opt-in.

Next, once agreed with Storefront and Accounting: how checkout stores the applied discount with the order and how the
invoice reads it. Discount-code management, campaigns and the subscriber back office come in later PRs.

Depends on the shared catalog (the products and categories a promotion targets) and on Admin & Identity (the shared
login and the `promotions:read` / `promotions:write` permissions).

## Run locally

1. `pnpm install`, then `pnpm db:deploy` against a disposable local database ([prisma/README.md](../../../prisma/README.md)).
2. Set the Marketing variables from `.env.example`:
   - `MARKETING_AUTH_MODE`: `identity` (default) or `local`;
   - `MARKETING_MANAGER_EMAILS` (local mode only);
   - `MARKETING_RESET_ENABLED`, `MARKETING_RESET_TOKEN` (local test setup only; reset is always off in a production
     build).
3. `pnpm dev`, then open `/marketing/promotions` or `/marketing/codes`.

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
[api/openapi.yaml](api/openapi.yaml) (0.11.0), also served at `/docs/marketing/openapi.yaml` and `/docs/marketing/openapi.json`; changelog:
[api/CHANGELOG.md](api/CHANGELOG.md). Base path
`/api/v1/marketing`. Success is `{ "data": ... }`, errors are `{ "error": { "code", "message", "fieldErrors"? } }`.
Money is a decimal with 2 places plus `currency` (`59.90`, `"EUR"`) on the wire.

| Operation                                                                                                                                                                       | Who calls it                         | Auth                       | Main errors                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /promotions`, `GET /promotions`, `GET/PATCH /promotions/{id}`, `POST /promotions/{id}/deactivate`                                                                         | Marketing back office                | marketing manager          | 400 `invalid_input` / `invalid_id`, 401, 403, 404 `promotion_not_found`, 503 `identity_unavailable` |
| `POST /discounts/codes`, `GET /discounts/codes`, `GET /discounts/codes/{id}`, `POST /discounts/codes/{id}/deactivate`                                                           | Marketing back office                | marketing manager          | 400, 401, 403, 404 `code_not_found`, 409 `code_already_exists`, 503                                 |
| `POST /experiments`, `GET /experiments`                                                                                                                                         | Marketing back office                | marketing manager          | 400, 401, 403, 503                                                                                  |
| `GET /experiments/{id}/assignment`, `POST /experiments/{id}/conversions`                                                                                                        | shop pages                           | public                     | 400, 404                                                                                            |
| `GET /newsletter/subscribers`, `GET /newsletter/subscribers/export`                                                                                                             | Marketing back office                | marketing manager          | 401, 403, 503                                                                                       |
| `POST/GET /campaigns`, `GET/PATCH /campaigns/{id}`, `POST /campaigns/{id}/send`, `POST/DELETE /campaigns/{id}/schedule`, `POST /campaigns/send-due`, `POST /campaigns/ai-draft` | Marketing back office                | marketing manager          | 400, 401, 403, 404, 409, 503                                                                        |
| `POST /events`, `GET /m/c/{campaignId}`                                                                                                                                         | Storefront checkout, links in emails | public                     | 400                                                                                                 |
| `GET /campaigns/reports`                                                                                                                                                        | Marketing back office                | marketing manager          | 401, 403, 503                                                                                       |
| `GET /promotions/active`                                                                                                                                                        | Storefront                           | public                     | none                                                                                                |
| `POST /discounts/validate`                                                                                                                                                      | Storefront checkout                  | public                     | 400                                                                                                 |
| `POST /newsletter/subscribe`                                                                                                                                                    | Storefront footer                    | public (session optional)  | 400                                                                                                 |
| `GET /newsletter/confirm`, `GET /newsletter/unsubscribe`                                                                                                                        | links in emails                      | public (token)             | none: 303 to `/newsletter/result`                                                                   |
| `GET /newsletter/outbox`                                                                                                                                                        | Marketing back office                | marketing manager          | 400, 401, 403, 503                                                                                  |
| `POST /reset`                                                                                                                                                                   | local tests                          | local only; optional token | 401, 404                                                                                            |

Server code in other features imports from `@/features/marketing/server`: `validateDiscount(cart)`,
`listPublicActivePromotions(now)` and `subscribeToNewsletter(body, headers)` (same rules as the HTTP route; throws a
`ZodError` for an invalid email). The same promotion operations are also available to AI agents at
`/api/mcp/marketing` (manager login; no reset or delete). Browser requests with an Origin header must use the
shop's origin. Set `MARKETING_MCP_READ_ONLY=true` to offer only the tools
that read (`list_active_promotions`, `list_promotions`, `check_cart_discount`), so an agent cannot change data.

## Data and integrations

Marketing uses the shared shop schema ([docs/commerce/README.md](../../../docs/commerce/README.md), "Pricing and
campaigns"). Its own tables are `newsletter_subscriber`, `marketing_outbox_email`,
`marketing_experiment`, `marketing_experiment_visitor`,
`marketing_campaign`, `marketing_campaign_click` and `marketing_attribution`. It also writes the shared `campaign` table.

| Table                                     | Marketing                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| `promotion`                               | writes automatic promotions (`automatic = true`); reads the promotion behind a code |
| `promotion_product`, `promotion_category` | writes a promotion's scope (foreign keys to the catalog)                            |
| `discount_code`                           | writes codes, each with its own promotion (`automatic = false`); reads (validate)   |
| `order_discount`                          | reads only: counts a code's applied, non-reversed uses for its limits               |
| `product`, `category`                     | reads ids only                                                                      |
| `newsletter_subscriber`                   | owns: one row per email; `customerId` set when a signed-in customer subscribes      |
| `marketing_outbox_email`                  | owns: emails stored instead of sent (today the double opt-in confirmation)          |
| `customer`                                | reads the signed-in customer's id (via Admin & Identity's `resolveShopCustomer`)    |

Money: cents and basis points in the database, decimals in the API. The conversion is exact; a value with more than
2 decimal places is rejected, never rounded. Discounts are rounded half up per line before summing.

Schema change for review: migration `20261128180000_promotion_description` adds a nullable `description` to
`promotion` (the customer-facing promotion text). It is additive.

Newsletter emails are stored in `marketing_outbox_email`, not sent; their links start with `BETTER_AUTH_URL` (the
shop's public address). A manager reads them with `GET /newsletter/outbox`.

`POST /reset` touches only Marketing's rows. A promotion or code that an order already used is deactivated instead of
deleted.

## Verification

- Module tests: `pnpm test src/features/marketing`.
- System test for promotions and validation (needs the app with `MARKETING_AUTH_MODE=local`,
  `MARKETING_MANAGER_EMAILS=manager@shop.test`, `MARKETING_RESET_ENABLED=true` and a disposable database):
  `BASE_URL=http://localhost:3000 DATABASE_URL=<same db> MARKETING_RESET_TOKEN=<token> node src/features/marketing/tests/system/steps-j-k.mjs`.
  It adds stand-in catalog rows (M1, M2) because the catalog is not in the repo yet.
- UI test: `MARKETING_E2E=1 pnpm test:e2e tests/e2e/marketing-promotions.spec.ts` with the same app settings. Skipped in
  CI, which has no database.

# Search & Recommendations

Five public GET APIs, protected moderation search, and developer documentation. The live catalog is read from the shared shop database. Storefront owns shopping UI and Admin & Identity owns the moderation UI. This feature owns no tables and no migrations.

## Public interfaces

- `/api/v1/search`: text matching, filters, sorting, pagination.
- `/api/v1/search?scope=moderation`: `checkShopPermission(headers, "offers:approve")` on every request, then matching active, pending, rejected, and blocked offers with their status. Removed offers are excluded. The default scope is public and does not read the session.
- `/api/v1/search/facets`: disjunctive category, seller, stock counts and price range.
- `/api/v1/search/autocomplete`: product names where each typed word starts a word of the name; names that start with the typed text first.
- `/api/v1/recommendations/similar`: same-category attribute/price ranking.
- `/api/v1/recommendations/also-bought`: co-purchase ranking from paid, non-cancelled orders. Empty without that evidence.
- `/docs/search-recommendations`: browser documentation, examples, request explorer.
- `/docs/search-recommendations/discover`: developer-facing UI for the public
  search and recommendation APIs. Storefront continues to own the
  customer-facing shopping UI.
- `/api/integrations/admin-identity/session`: same-origin proxy for the
  Admin & Identity `GET /auth/session` contract, used only to display shared
  login status in the discovery workbench. It forwards the session cookie,
  validates the response, and does not gate anonymous discovery APIs.
- `/docs/search-recommendations/openapi.json`: schema-derived OpenAPI 3.1 download.

All JSON success responses use `{ data: ... }`; failures use `{ error: { code, message } }`. Public requests require no token and return only active offers, including out-of-stock offers by default. Requests reject unknown/repeated keys and invalid numbers. Query defaults, limits, schemas, response examples and errors are documented on the website and in [API-CONTRACT.md](../../../docs/search-recommendations/API-CONTRACT.md).

Public client-safe exports: `DiscoveryItem`, `MarketplaceOffer`, response-envelope types and wire query-parameter types (inferred from Zod). Public server exports: `handleDiscoveryRequest`, documentation composition and OpenAPI generation. Routes consume `server/index.ts`. Schemas live in `schemas/`, pure normalization in `utils/`, matching and recommendation logic in `server/services/`, source adapters and lazy snapshot loading in `server/repositories/`. Zod schemas and inferred types define contracts; no other team's internals are imported.

## Data sources and limits

`listDiscoveryOffers` from `@/features/marketplace/server` is the catalog read. Search does not import Marketplace repositories. `public` uses Marketplace's public-offer rule (active offer, seller, and product, with an active item). `moderation` returns active, pending, rejected, and blocked offers that still have an active item. The live handler loads both on every request.

Each Marketplace offer is mapped to the search offer. `category` is the category slug. `priceMinor` and `availability` are the offer's cheapest active item and its stock. Relative image paths are prefixed with the `BETTER_AUTH_URL` origin, or the Vercel host when that URL is unset; an image that is still not an absolute HTTP(S) URL is dropped. A non-EUR offer or any other row that fails the offer schema is skipped. One bad row does not fail the catalog. Offer IDs must be unique. The same product may appear on more than one offer. More than 10,000 records fails the load. Removed offers never appear. Prices include VAT and exclude Marketing discounts.

Also-bought reads `Order`, `Payment`, and `OrderLine` through the shared Prisma client. An order qualifies when its status is not `CANCELLED` and it has a `CONFIRMED` payment. Product ids come from the order line's offer item. The read selects no customer, email, or address. No qualifying orders means an empty recommendation, not a similar-products fallback. Checkout does not write orders yet, so this list stays empty until those rows exist.

The 24-record mock catalog remains in `server/repositories/mock-sources.ts` for ranking tests only. The HTTP routes do not use it.

Errors: `INVALID_INPUT` (400), `PRODUCT_NOT_FOUND` (404), `CATALOG_UNAVAILABLE` (503), `RECOMMENDATION_DATA_UNAVAILABLE` (503), `INTERNAL_ERROR` (500). Hidden/missing sources are indistinguishable. All public API responses use `Cache-Control: no-store`.

## Development and verification

Run `pnpm dev` and visit `/docs/search-recommendations`. Set `DATABASE_URL` (local PostgreSQL or Neon), `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET`, then `pnpm db:deploy`. Search is empty until Marketplace has an active seller, an active product, and an approved offer. A moderator is a shop account granted `offers:approve`. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. See [the docs entry page](../../../docs/search-recommendations/README.md).

Tests exercise actual route exports, provider failures, visibility, ranking, filters, facets, pagination, snapshot concurrency, and documentation examples against real fixture responses. OpenAPI schemas are derived from Zod; prose covers rules JSON Schema cannot express, including repeated HTTP keys and price relationships.

## Handoff

Marketplace, Admin and Storefront contract reviews plus two external-group approvals remain required before merge. The order read is a documented cross-feature query because checkout and orders still have no owning service. Webhooks, discounts, and personalization are deferred.

Historical exercise submission files and evidence remain unchanged. The current [MODULE.md](MODULE.md) describes implementation; docs/search-recommendations/exercises/session-4-context-package/MODULE.md is the frozen exercise version.

## MCP and team playground (Session 5)

The public Streamable HTTP endpoint `/api/mcp/search-recommendations` exposes five tools mirroring the existing GET API and the `erp://search-recommendations/openapi` resource. Python stdio is available under `tools/search-recommendations-mcp`. Both adapters translate to HTTP; feature business logic remains here. The scoped internal HTTP exception awaits maintainer review.

`/docs/search-recommendations/playground` is a developer-only experiment surface, not Storefront UI. A shared team code (`PLAYGROUND_ACCESS_CODE`) unlocks it and sets an httpOnly cookie; no login or database is involved. The default configuration disables model runs. Model URLs/credentials stay server-side. Runs are stored only in the browser.

Read [Session 5 setup and status](../../../docs/search-recommendations/exercises/session-5-mcp/README.md). Run `pnpm contract:check`, `pnpm test:e2e` and the Python adapter tests in addition to the repository checks. The generated YAML and Python tool contract must remain in sync with Zod/metadata. No real provider or deployment capability is claimed until verified with genuine configuration.

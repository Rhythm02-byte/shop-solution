# Marketplace

## Scope and status

Owned by the Marketplace team: seller onboarding, seller listings with moderation, the public offer catalog, and seller dashboards. See the [team directory](../../../docs/team-ownership.md).

Implemented on the [canonical shop schema](../../../prisma/schema.prisma). There is no Marketplace-specific table or migration. This feature reads and writes the shared `Seller`, `Product`, `Offer`, `OfferItem` and `InventoryBalance` models described in the [shared shop data model](../../../docs/commerce/README.md).

- **API:** `/api/v1/marketplace/*`, contract 3.2.0 with changelog ([OpenAPI](api/openapi.yaml)).
- **Developer docs:** `/docs/marketplace` on the running site, with a quick start, API pages with examples, a guide for AI agents, and team integration. Marketplace has no MCP server; agents use the HTTP API. Sources: [`docs/navigation.ts`](docs/navigation.ts) and [`components/docs/`](components/docs/).
- **UI:** seller dashboard at `/seller`. It covers shop setup, listing products with variations and images, sales, and shop details.
- **Moderation:** API only. Admin & Identity builds the moderation pages (agreed in session 6).

**Seller classification and commission.** Company-owned shops are `internal`. Third-party shops are `external`. New and existing sellers default to external. A moderator can classify a pending shop during approval. Moderators cannot approve a shop they belong to as internal. The private `SellerAccount` includes `classification`, the configured `commissionBasisPoints` (integer 0 to 10000, `1200` = 12 %, default `1000`), and `effectiveCommissionBasisPoints` (zero for internal shops, the configured rate for external shops). Approval preserves the configured rate. Classification and effective commission are read-only in the seller dashboard.

## Run locally

Follow the [repository setup](../../../README.md#local-setup), then:

```sh
# .env
MARKETPLACE_MODERATOR_EMAILS="you@example.com"   # may approve shops and offers
MARKETPLACE_IMAGE_DIR=""                          # only without UPLOADTHING_TOKEN; empty: .data/marketplace-images
```

### Sample data

```sh
# .env: MARKETPLACE_SEED_PASSWORD="choose-a-local-password" (at least 8 characters)
pnpm db:deploy
pnpm marketplace:seed
```

This adds 8 categories and 12 verified shops with 96 approved products, including variants and sold-out items. All names are made up and the images are generated placeholders. The [script](../../../scripts/marketplace-seed.ts) uses the Marketplace services, so the normal rules apply; the data is in [`utils/sample-catalog.ts`](utils/sample-catalog.ts).

- It only runs when `DATABASE_URL` points at localhost, and never with `NODE_ENV=production`.
- It can run again: existing sample shops and products are skipped and other data is left alone.
- Sign in at `/seller` as `seed-seller-01@example.test` to `seed-seller-12@example.test` with your `MARKETPLACE_SEED_PASSWORD`. Changing the variable later does not change existing accounts.
- Image files go to UploadThing when `UPLOADTHING_TOKEN` is set, otherwise to the local image directory. Each developer seeds their own database.

### Your own shop

Open `/seller`, create an account, set up a shop and list a product. Listing needs at least one row in `Category`; Marketplace itself only reads categories, and the sample data adds some locally.

To make the listing public, sign in as a moderator and call `POST /api/v1/marketplace/sellers/{sellerId}/approve` and `POST /api/v1/marketplace/offers/{offerId}/approve`. The offer then appears in `GET /api/v1/marketplace/catalog/offers`.

| Variable                       | Purpose                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `MARKETPLACE_MODERATOR_EMAILS` | Interim: comma-separated e-mails that may verify shops and moderate offers.                                                       |
| `MARKETPLACE_SEED_PASSWORD`    | Local only: password of the sample sellers created by `pnpm marketplace:seed`. Never commit it.                                   |
| `MARKETPLACE_IMAGE_DIR`        | Development only, without `UPLOADTHING_TOKEN`: local directory for image bytes. Defaults to `.data/marketplace-images` (ignored). |

Configure UploadThing before creating a listing. See the [upload setup](../../../docs/uploads.md). In the creation form, choose up to four product photos, each up to 8 MB, and wait for the previews. Move or remove photos before submitting. The first photo is the main image.

The creation action verifies the upload callback proof against the signed-in uploader and saves `serverData.url` in `OfferImage.url` along with the image metadata. The catalog and dashboard use that URL when present and fall back to the existing storage-key route for local images. UploadThing photo URLs can be viewed by anyone who has the link. Removing a preview or abandoning the form leaves the uploaded file on UploadThing.

The upload endpoint (`POST /api/v1/marketplace/sellers/{sellerId}/images`) still serves API clients, product edits and variation-specific images. It stores the bytes on UploadThing under the image key, and `GET /api/v1/marketplace/images/{imageKey}` reads them back after the usual visibility check. Production requires `UPLOADTHING_TOKEN`; without it the local directory is used, which suits development only.

## Public contract

- **OpenAPI:** [api/openapi.yaml](api/openapi.yaml), also served at `/api/v1/marketplace/openapi.yaml` and `/api/v1/marketplace/openapi.json`. `/docs/marketplace/openapi.yaml` and `.json` serve the same contract with the complete server address, ready for Postman. It is generated from the Zod schemas the routes validate with ([api/openapi.ts](api/openapi.ts)). After changing a schema or route, run `node --import tsx scripts/export-marketplace-contract.ts` and commit the YAML. `tests/contract.test.ts` fails when the YAML is stale or a route and the document disagree.
- **In-app callers** (Storefront, Search & Recommendations, Analytics) import the same operations from `@/features/marketplace/server`. Server code doesn't fetch these routes over HTTP. Search loads its catalog with `listDiscoveryOffers("public" | "moderation")`. That read is not an HTTP route. `public` is the public-offer rule. `moderation` is active, pending, rejected, and blocked offers that still have an active item.

Conventions: IDs are the canonical `cuid` IDs, without prefixes. Money is integer minor units, VAT included (`1999` = EUR 19.99), EUR only for now. Timestamps are ISO 8601 UTC. Success bodies are `{ data }`; failures are `{ error: { code, message, fieldErrors? } }`. Statuses are lowercase on the wire.

| Route                                         | Who                                           | Server function                 |
| --------------------------------------------- | --------------------------------------------- | ------------------------------- |
| `GET /catalog/offers`                         | public                                        | `listCatalogOffers`             |
| `GET /categories`                             | public                                        | `listCategories`                |
| `GET /offers/{offerId}`                       | public                                        | `getOffer`                      |
| `GET /products/{productId}`                   | public                                        | `getProduct`                    |
| `GET /sellers/{sellerId}`                     | public                                        | `getSeller`                     |
| `GET /sellers/{sellerId}/offers`              | public                                        | `listSellerOffers`              |
| `GET /images/{imageKey}`                      | public once a public offer uses it; see below | `getListingImage`               |
| `POST /sellers`                               | signed-in user                                | `registerSeller`                |
| `GET /sellers/me`                             | signed-in user                                | `getMyShop`                     |
| `PATCH /sellers/{sellerId}`                   | shop member                                   | `updateSeller`                  |
| `POST /sellers/{sellerId}/images`             | shop member                                   | `uploadListingImage`            |
| `POST /sellers/{sellerId}/offers`             | shop member                                   | `createOffer`                   |
| `PATCH /offers/{offerId}`                     | shop member                                   | `updateOffer`                   |
| `GET /offers?sellerId=&status=`               | shop member (own shop) or offer moderator     | `listOffers`                    |
| `GET /sellers/{sellerId}/sales`               | shop member                                   | `listSales`                     |
| `GET /sellers?status=`                        | seller moderator                              | `listSellers`                   |
| `POST /sellers/{sellerId}/approve`, `/reject` | seller moderator                              | `approveSeller`, `rejectSeller` |
| `POST /offers/{offerId}/approve`, `/reject`   | offer moderator                               | `approveOffer`, `rejectOffer`   |

Seller approval accepts an optional JSON body such as `{"classification":"internal"}`. If a body is supplied, use `internal` or `external`. A bodyless request selects `external`. Approval saves the classification with the transition to `active` in one update. Repeated approval returns `409 INVALID_STATUS_CHANGE`. Registration and profile updates reject classification and commission fields. The public seller and catalog responses omit those fields.

**Offer shape.** An offer carries its product's name, description, category (`categorySlug`) and attributes. `items` lists its active offer items: one per variant, each with `offerItemId`, price, `stock` (`onHand`) and `available` (`onHand − held`). Each item has `options`, for example `{ "Size": "M", "Color": "Blue" }`, and `variationOptions` lists the option names in display order with their values, ready for option pickers. A product without variations has a single item whose `variantCode` is `default` (`hasVariations: false`). Carts and order lines reference `offerItemId`.

**Catalog feed** for Search and Storefront: run a full load by following `nextCursor` until it is null, then poll with `updatedSince` set to the largest `updatedAt` you have seen. Listing edits (product facts, price, stock set by the seller, images) bump the offer's `updatedAt`. Stock changes made by checkout do not, so read `available` when you need current availability. Offers that stop being public drop out of the feed, so repeat a full load from time to time.

### Business rules

- **Shops.** `pending` → `active` (approved) or `terminated` (rejected, with a reason). `suspended` and `terminated` shops cannot change details or list products. A user has at most one shop that is not `terminated`. Registering makes the session user a `SellerMember` with role `owner`. Every seller operation checks that membership; a browser-supplied seller ID is only a lookup key.
- **Listing.** `createOffer` creates a `draft` `Product` with its variants, the shop's `pending` `Offer`, one `OfferItem` and `InventoryBalance` per variant, and `OfferImage` rows. A moderator moves the offer to `active` or `rejected`. Approving also activates the product while it is still `draft`. An archived product stays archived.
- **Review on edit.** Changing text, category, attributes, images, which variations exist, their labels or images, or measurements sends an `active` offer back to `pending`. Price and stock changes do not. Any edit of a `rejected` offer resubmits it. `blocked` and `removed` offers are locked.
- **Shared products.** Product facts (name, description, category, attributes, measurements) can only change while no other shop offers the same product (`PRODUCT_SHARED`). Price, stock and images are per offer.
- **Variant options.** A seller defines up to 3 options (for example Size: S, M, L and Color: Blue, Red). The dashboard creates a variation for every combination; each has its own price, stock and images and can be left out. Options are stored in `ProductVariant.attributes`. Either every variation of an offer carries options with the same names or none do, and each combination appears once. Changing an option value sends an active offer back to review. Variations created before options existed keep their plain label.
- **Product details.** `Product.attributes`, up to 10 name/value pairs such as Material or Brand.
- **Category presets.** Choosing a category suggests its usual options and details, such as Size and Color plus Material and Fit for Clothing, or Storage plus Brand and Model for Electronics (`utils/category-presets.ts`). They are suggestions only and the server enforces none of them.
- **Variations.** Up to 100. Removed variations are deactivated (`OfferItem.active = false`), never deleted, so carts and order history keep their references. Turning variations off reuses the product's `default` variant. Measurements are stored on each variant; the offer shows the first item's.
- **Stock.** The seller sets `InventoryBalance.onHand`. It cannot go below `held` (`STOCK_BELOW_HELD`). Reservations and decrements belong to the checkout owner.
- **Public reads.** An offer is public only when the offer, its shop and its product are `active` and it has an active item. Public reads never return a shop's legal name, e-mail or address.
- **Local images.** JPG, PNG or WEBP, at most 5 MiB, detected from the file signature. An upload returns an `imageKey` (`mkt_<sellerId>_<random>`) bound to that shop. Each key can be attached to one offer once, as an offer image or an item image (`IMAGE_IN_USE`). An image is public once a public offer uses it. Before that, only shop members can see it, plus offer moderators once it is attached; anyone else gets 404.
- **Sales.** `listSales` reads the canonical `OrderLine` rows of the shop's offer items with the order status and whether a payment is `CONFIRMED`. Marketplace records no sale and writes no order, payment or stock decrement.

### Errors

| HTTP      | Codes                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | `VALIDATION_ERROR` (with `fieldErrors`, including an unknown `categorySlug` or image key)                                                                 |
| 401       | `UNAUTHENTICATED` (checked before a request body is read)                                                                                                 |
| 403       | `FORBIDDEN` (missing permission, another shop, another shop's image, or a cross-site write)                                                               |
| 404       | `SELLER_NOT_FOUND`, `OFFER_NOT_FOUND`, `PRODUCT_NOT_FOUND`, `IMAGE_NOT_FOUND`                                                                             |
| 409       | `SELLER_EXISTS`, `SELLER_NOT_ALLOWED`, `OFFER_LOCKED`, `INVALID_STATUS_CHANGE`, `PRODUCT_SHARED`, `STOCK_BELOW_HELD`, `IMAGE_IN_USE`, `CONCURRENT_UPDATE` |
| 413 / 415 | `IMAGE_TOO_LARGE` / `INVALID_IMAGE`                                                                                                                       |

### Seller dashboard

`/seller` follows [DESIGN.md](../../../DESIGN.md) and uses the shared components. The logic behind its lists and totals is in [`utils/seller-overview.ts`](utils/seller-overview.ts).

- **Needs your attention** lists rejected products with the moderator's reason. While the shop is active, it also lists sold-out products. Each entry opens the product.
- **Products** can be filtered by status and searched by name, category or variant. "Available" is stock minus what open checkouts hold. Blocked products show the moderator's reason.
- **Sales** totals leave out cancelled orders and show how much is not paid yet. Products still load when sales cannot, and each has its own "Try again".
- **Adding and editing** takes the whole screen. The save bar stays visible. A problem with a basic field, image, price, stock or measurement is shown beside that field, which gets keyboard focus. Problems with variants or product details are explained in the save bar.
- **Signing in** uses the shared `/login` and `/signup` pages. Visitors see an introduction on `/seller` with links that carry `?next=/seller`. Both forms return with a full page load, so Storefront's global CSS (`src/app/(storefront)/storefront.css`) does not stay active on the dashboard. Any signed-in user can set up a shop; access to an existing shop comes from `SellerMember`. Signing out uses Admin & Identity's `SignOutButton`.

## Data and integrations

| Shared model                    | Marketplace use                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Seller`, `SellerMember`        | Writes. Shops, their status and the owner membership.                                                   |
| `Product`, `ProductVariant`     | Writes products that sellers list (see open decision 2); activates a `draft` product on first approval. |
| `Offer`, `OfferItem`            | Writes. Listings, moderation status, prices, active items.                                              |
| `InventoryBalance`              | Writes `onHand` only (see open decision 4). Reads `held`.                                               |
| `OfferImage`                    | Writes. Storage key and metadata, plus the URL for UploadThing photos.                                  |
| `Category`                      | Reads. Choosing a listing category.                                                                     |
| `OrderLine`, `Order`, `Payment` | Reads. A shop's sales.                                                                                  |
| `User`                          | References through `SellerMember.userId` (Better Auth, Admin & Identity).                               |

Code layout follows the [feature guide](../../../docs/feature-guide.md):

| Path                                                    | What it does                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `schemas/marketplace.schema.ts`                         | Zod validation of every input                                                     |
| `types/marketplace.ts`                                  | Response shapes (client-safe)                                                     |
| `server/services/rules.ts`                              | Pure business rules: visibility, review on edit, items, held stock, image keys    |
| `server/actions/create-offer.ts`                        | Validates and creates a listing with its product photos                           |
| `server/services/*.ts`                                  | Sellers, offers, images, sales                                                    |
| `server/repositories/mappers.ts`, `image-store.ts`      | Canonical rows ↔ contract shapes; image byte storage                              |
| `server/access.ts`                                      | Session → actor and interim permissions                                           |
| `server/api-handlers.ts`, `server/http.ts`              | One handler per route; `src/app/api/v1/marketplace/**/route.ts` re-exports them   |
| `components/`                                           | Seller dashboard; `variant-editor.tsx` (options → variants), `details-editor.tsx` |
| `utils/variant-options.ts`, `utils/category-presets.ts` | Option combinations and labels; suggested options and details per category        |

**Depends on:** Admin & Identity (Better Auth session; `readShopActor` and `checkShopPermission` are published but not used here yet; moderation pages; catalog categories). **Consumers:** Storefront and Search & Recommendations (catalog reads), Analytics (catalog and sales reads). Checkout writes the orders that `listSales` reads.

### Interim choices

Each is in one place, so it can be swapped without touching callers.

| Topic         | Today                                                                                                           | Replace when                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Session       | `server/access.ts` calls `@/server/auth` directly                                                               | Follow-up: `readShopActor` is available now                                                  |
| Moderators    | E-mails in `MARKETPLACE_MODERATOR_EMAILS` (`permissionsFor`)                                                    | Follow-up: `checkShopPermission` with `sellers:verify` and `offers:approve` is available now |
| Login UI      | A sign-in and sign-up card on `/seller` using Admin & Identity's `authClient` (`components/seller-sign-in.tsx`) | Follow-up: the shared `/login` page is available now                                         |
| Image storage | UploadThing by `customId` (`server/repositories/image-store.ts`); local disk in development without a token     | Uploads move to the UploadThing client flow everywhere                                       |

### Open decisions

1. **Commission and payouts.** Marketplace exposes `effectiveCommissionBasisPoints` from `@/features/marketplace/server` for Storefront to use when it snapshots the effective rate on each purchased order line. Accounting needs to calculate and persist commission using that snapshot and the VAT-inclusive line gross after discount, rounded half up. Those steps are pending, as are payout and reversal policies. Historical transactions should retain their recorded amounts. A missing historical rate should stay unknown. Admin & Identity owns the staff moderation UI and needs to confirm the shared permission contract before Marketplace replaces its email allowlist.
2. **Who creates products.** Marketplace creates a `draft` `Product` for each new listing and activates it on approval. Catalog editing belongs provisionally to Admin & Identity. Agree whether sellers may create products and how a seller offers an existing product. There is no operation for that yet.
3. **Categories.** No team manages categories yet. Listing needs at least one; `pnpm marketplace:seed` adds some to a local database only.
4. **Stock authority.** Inventory ownership is unassigned. Marketplace writes only `onHand` for its sellers' items and never `held`.
5. **Variant order.** `ProductVariant` and `OfferItem` have no position column, so items are returned in creation order. A seller's reordering of variations is not kept.
6. **Image cleanup.** Uploads that were never attached are not removed.
7. **Category templates.** `Category` has no column for the options or details a category expects, so the presets live in Marketplace code and are not enforced. If the class wants required attributes per category, for example "Clothing must have Size", that needs a shared template agreed with the catalog owners.

## Verification

```sh
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test        # src/features/marketplace/tests: rules, schemas, access, dashboard logic, options, sample data, docs, contract, story
pnpm build
```

### Level 1 tests

Without a database (the database test is skipped):

```sh
pnpm test src/features/marketplace
```

With the database story test, using a new local database. Start PostgreSQL first with `docker compose up -d db`. The commands are for a Bash or Zsh shell:

```sh
docker compose exec db createdb -U shop marketplace_story_test
export MARKETPLACE_TEST_DATABASE_URL="postgresql://shop:shop@localhost:5432/marketplace_story_test"
DATABASE_URL="$MARKETPLACE_TEST_DATABASE_URL" pnpm db:deploy
pnpm test src/features/marketplace
docker compose exec db dropdb -U shop marketplace_story_test
unset MARKETPLACE_TEST_DATABASE_URL
```

- `tests/story.test.ts` checks the story rules: listing, approval, pack prices and held stock.
- `tests/story.db.test.ts` runs the story through the real API handlers, Better Auth, PostgreSQL and a temporary image folder. It checks each Marketplace response against the contract. It creates the order and the held stock itself because checkout does not do this yet.
- The database test adds data, so it only accepts a local database whose name ends in `_test`. CI does not run it.

The [status report](docs/status-report.md) lists which story steps work, which do not, and why.

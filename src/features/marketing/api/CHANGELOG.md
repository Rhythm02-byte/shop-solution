# Marketing API changelog

Contract: [openapi.yaml](openapi.yaml) (OpenAPI 3.1), served under `/api/v1/marketing`.

## 0.18.0 (24 Dec 2026): key numbers and ROI

0.15.0 to 0.17.0 are used by PR #110, which is still in review. Additions only.

- New: `GET /kpis` with active codes, redemptions (7 days), confirmed subscribers and campaign revenue (30 days).
  Needs `promotions:read`. Shown on the new overview page `/marketing` (MAR-31).
- New: `PUT /campaigns/{id}/cost`. Reports add `refunds`, `netRevenue`, `cost`, `roiPercent` and `invoicedOrders` (MAR-39).
- `revenue` in reports is Accounting's invoice total once an order has an invoice. Accounting only issues an invoice that
  equals the order total, so the number does not change.
- The report screens show the ROI, the cost field and whether Accounting's invoices were used (MAR-43).
- New: `GET /campaigns/reports/export` (CSV), and charts on the report screens (MAR-47).
- Fixed: orders whose payment Accounting rejected no longer count in reports, ROI and campaign revenue. They stay
  `PLACED`, so the check for cancelled orders missed them (MAR-51).
- Additive migration `marketing_campaign_cost`: nullable `marketing_campaign.costMinor`.

## 0.14.0 (20 Dec 2026): remaining migration and review

- PATCH /discounts/codes/{id} and the code edit screen validate changes against the existing code; optional limits, end date, campaign and scope can be cleared.
- GET /health restores the original Marketing liveness endpoint.
- Restored the public embeddable newsletter signup/demo and Marketing checkout demo.
- Scheduled campaigns have a standalone worker and an authenticated scheduler trigger.
- Campaign tracking accepts safe shop destinations. CloudEvents are deduplicated by source and ID.
- Public tracking, experiment assignment/conversion, newsletter signup and order events have database-backed rate limiting, with 429 and Retry-After.
- Recorded order discounts require Marketing read access over HTTP. Browser order events validate the authenticated customer's order ownership before recording any event.
- Newsletter signup links only matching account emails. Invalid subscriber filters return 400, and staff mutations reject cross-origin browser requests.
- Additive migrations introduce Marketing request counters and event receipts.

## 0.13.0 (20 Dec 2026): remaining Marketing MVP ports

- Free-shipping codes, optional `shippingCost` and separate `shippingDiscount` in validation (MAR-25).
- `GET /orders/{orderId}/discounts` reads recorded allocations and shipping savings. Cancelled or reversed orders free code usage and are excluded from attribution (MAR-25, MAR-27).
- Manager-only `GET /newsletter/status`, optional subscription source and transactional consent history (MAR-30).
- Confirmation and campaign emails have shared templates, plain text and an optional HTML alternative in the outbox (MAR-34).
- The additive migration adds `marketing_consent_event`, `newsletter_subscriber.consentSource` and `marketing_outbox_email.htmlBody`. Existing source and HTML fields remain null until generated.

## 0.12.0 (13 Dec 2026): back-office screens from the team repository

The screens of the team repository (sidebar, list pages, create pages, dialogs), in the shop's colours.
New migration: `openedAt` on the outbox.

- New: `GET /me`, `GET /outbox`, `GET /outbox/{id}`, `POST /outbox/{id}/open`,
  `GET /campaigns/{id}/recipients/count`, `GET /campaigns/{id}/report`.
- `limit` and `offset` on the code and subscriber lists; `status` on the campaign list.
- Changed field names in reports (`emailsSent`, `uniqueClicks`, `discountGiven`, `opens`) and error codes
  (`not_sendable`, `not_editable`, `not_schedulable`, `not_cancellable`).

## 0.11.0 (13 Dec 2026): campaign reports

Ported from the team repository. No migration.

- Manager: `GET /campaigns/reports`, screen `/marketing/reports`.
- Not included: email open counts.

## 0.10.0 (13 Dec 2026): campaign tracking and attribution

New tables `marketing_campaign_click` and `marketing_attribution`.

- Campaign emails link to `/m/c/{campaignId}`, which redirects to the shop with `?mkt=`.
- `POST /events` answers checkout's `order.placed` (404 before). A campaign's code wins over a link; links count 7 days.
- Amounts and discounts are read from the saved order, not from the event.

## 0.9.0 (13 Dec 2026): campaigns

Ported from the team repository. New table `marketing_campaign`; the outbox gets `campaignId` and the kind `campaign`.

- Manager: create, edit, send, schedule and cancel campaigns; AI text suggestion (needs `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`).
- A discount code can name a `campaignId`.
- No scheduler: due campaigns go out with `POST /campaigns/send-due` (button on the screen).
- Not included: sending to a CRM segment.

## 0.8.0 (13 Dec 2026): subscriber administration

Ported from the team repository (MAR-18). No migration.

- Manager: `GET /newsletter/subscribers`, `GET /newsletter/subscribers/export` (CSV).
- Screens `/marketing/subscribers` and `/marketing/outbox`.

## 0.7.0 (13 Dec 2026): A/B experiments

New tables `marketing_experiment` and `marketing_experiment_visitor`.

- Manager: `POST` and `GET /experiments` (results per variant), screen `/marketing/experiments`.
- Public: `GET /experiments/{id}/assignment`, `POST /experiments/{id}/conversions`, demo product page
  `/marketing/experiments/demo/{id}`.

## 0.6.0 (13 Dec 2026): discount code management

Ported from the team repository (MAR-16), rebuilt on the shared tables. No database migration.

- Marketing manager: `POST` and `GET /discounts/codes`, `GET /discounts/codes/{id}`,
  `POST /discounts/codes/{id}/deactivate`. Reading needs `promotions:read`, changing
  `promotions:write`.
- Back-office screen `/marketing/codes`.
- Not included: editing a code and free-shipping codes.

## 0.5.0 (9 Dec 2026): newsletter sign-up

Ported from the team repository (MAR-10), adapted to the shared app.

### Operations

- Public: `POST /newsletter/subscribe` (202, `pending` or `subscribed`), `GET /newsletter/confirm` and
  `GET /newsletter/unsubscribe` (303 to the public page `/newsletter/result`).
- Marketing manager: `GET /newsletter/outbox`.
- `POST /reset` also deletes newsletter subscribers and outbox emails and reports their counts.

### Back-office login

- The default mode (`MARKETING_AUTH_MODE=identity`) now uses the shared shop login (Admin & Identity's
  `checkShopPermission`, Better Auth session cookie) instead of the separate Identity service (`erp_access_token`).
- Reads need `promotions:read`, changes need `promotions:write` (migration `20261202120000_admin_identity_marketing_promotions`,
  roles `marketing_manager` and `marketing_staff`). A 403 names the missing permission.
- `MARKETING_MANAGER_PERMISSION` is removed. The security scheme `IdentitySession` is now `ShopSession`.

### Compared with the team repository

- The subscribe body has only `email`. A signed-in customer is taken from the session; `customerId` in the body is
  rejected (400).
- Ids are cuids. The outbox read has `limit` 1 to 100 (default 50).
- Confirmation emails also carry the unsubscribe link.

### Schema

Migration `20261209185146_marketing_newsletter` (additive): tables `newsletter_subscriber` (optional foreign key to
`customer`, set to null when the customer is deleted) and `marketing_outbox_email`, enums
`NewsletterSubscriberStatus` and `MarketingEmailKind`. `Customer` gets the relation field `newsletter` (no column).

## 0.4.0 (28 Nov 2026): first version in shop-solution

Promotion management and discount validation on the shared shop schema. Earlier versions (0.1.0 to 0.3.0) lived in
the Marketing team's own repository.

### Operations

- Back office (marketing manager): `POST /promotions`, `GET /promotions`, `GET/PATCH /promotions/{id}`,
  `POST /promotions/{id}/deactivate`.
- Public: `GET /promotions/active`, `POST /discounts/validate`.
- Local test setup only: `POST /reset` (always off in a production build; in development only with
  `MARKETING_RESET_ENABLED=true`, optional bearer token).

### Compared with the team repository's 0.3.0

- Money on the wire is unchanged: a decimal with 2 places plus `currency` (`59.90`, `"EUR"`). The database stores
  cents and basis points; Marketing converts exactly and rejects more than 2 decimal places.
- `promotionId` and `campaignId` are opaque strings (cuids), no longer UUIDs.
- `productIds` / `categoryIds` must be ids from the shared catalog; an unknown id is a 400 with
  `fieldErrors.productIds` (or `categoryIds`).
- `PromotionAdmin` has no `createdAt` / `updatedAt`; lists are ordered by `validFrom`, newest first.
- A code's use for `maxUses` / `maxUsesPerCustomer` is counted from applied, non-reversed `order_discount` rows.
- The reset response has `deleted` and `deactivated` counts.

### Not in this version

`POST /events` (`order.placed`) and `GET /orders/{orderId}/discounts` wait for an agreement with Storefront and
Accounting on how checkout stores the applied discount and how the invoice reads it.

### Schema

Migration `20261128180000_promotion_description`: a nullable `description` on `promotion`, for review.

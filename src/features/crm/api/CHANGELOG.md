# CRM API changelog

## Unreleased

- Checkout support links can open the failed-purchase form with the attempt ID
  already filled in.
- CRM temporarily accepts well-formed failed-purchase references from customers
  while the Storefront lookup is pending.

## 0.6.0

- The customer timeline now shows purchases alongside support questions and
  replies. Each order appears once, at the time it was placed, even if CRM
  never received an order notification.

## 0.5.0 — shared-app integration review candidate

This ports the separate CRM 0.5.0 draft into the shared repository. It is an
integration candidate with version parity to that unpublished draft, not a
claim of consumer sign-off or a new agreed release. Review these transport and
namespace changes with affected owners before publishing or merging.

- Use native shared Better Auth sessions and Admin & Identity's public actor,
  live permission and canonical customer-binding interfaces. Remove the separate
  application's authentication bridge from this target runtime.
- Namespace JSON routes under `/api/v1/crm`. Canonical bound customers can create
  and read their own support records; explicit live grants govern staff access.
  Cross-customer scope denial is 403; missing records are 404.
- Preserve order questions, staff replies, source-linked chronological history
  and strict validation. Staff authors are server-derived; replies are visible
  only within the intended customer's scope.
- Publish CRM customer-profile summaries and internal notes. Notes require
  `customers:read` for reads or `customer_notes:write` for writes and never enter
  customer-visible history. Existing customer records are never provisioned by CRM.
- Require exact same-origin `Origin` for custom JSON writes and private/no-store
  responses. Additive CRM tables reference canonical customer and user IDs.
- Keep the order-owner HTTP operation explicitly marked as a proposal. Unverified
  failed-purchase writes return 503 until an agreed purchase-attempt operation is
  available; no checkout, stock or reservation operation is invented.

Affected reviewers: Admin & Identity, Storefront, Logistics and shared schema
maintainers, plus the repository's required independent review groups. This
candidate does not establish real Storefront compatibility or a shared a–o pass.

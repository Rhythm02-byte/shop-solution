# admin-identity

Scope: Accounts, authentication, roles and permissions, and the staff back office. Products and offers belong to Marketplace; back-office product and moderation screens use Marketplace's interface.

Status: Better Auth foundation is wired through src/server/auth.ts, src/server/db.ts and /api/auth/[...all]. Read docs/tech-stack.md for the handoff. The server-side permission check, the first permission catalogue, the sign-in helpers for Storefront's login pages, customer provisioning (`getOrCreateCustomer`), the own-account page `/account`, account and role administration at `/admin/users` and the first-admin CLI `pnpm identity:grant` are in place. Email verification, password reset, SSO and 2FA follow.

Read ../../../docs/architecture.md and ../../../docs/coding-conventions.md.

See the [shared authentication guide](../../../docs/authentication.md) for the proposed Better Auth setup, permission contract, and migration plan for external Identity consumers.

## Folder responsibilities

- components: feature UI.
- hooks: client React hooks, only when needed.
- server/actions: thin server entry points; authenticate, authorize and validate input.
- server/services: business rules and workflows.
- server/queries: read use cases; use repositories where useful.
- server/repositories: feature-owned persistence access.
- schemas: Zod input validation.
- types: feature-specific types.
- utils: pure helpers.
- tests: meaningful feature tests.

## Integration contract

Consumers import `index.ts` (client-safe types and `shopPermissions`) or `server/index.ts` (server only).

| Operation                                  | Result                                                                                                               | Use                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `readShopActor(headers)`                   | `authenticated` with `{ userId, emailVerified }`, `anonymous` (missing, expired or revoked session) or `unavailable` | Who is signed in. Never returns the session token.                                 |
| `checkShopPermission(headers, permission)` | `allowed` with the actor, `unauthenticated`, `forbidden` or `unavailable`                                            | Server-side check before a protected page, action or API. Map to 401, 403 and 503. |
| `resolveShopCustomer(headers)`             | `authenticated` with `{ actor, customerId: string \| null }`, `anonymous` or `unavailable`                           | Read-only canonical binding for CRM self-access.                                   |
| `getOrCreateCustomer(userId)`              | `{ customerId, userId }`; throws on database errors                                                                  | The user's `Customer` row, created empty on first customer use. Map errors to 503. |
| `GET /api/v1/identity/customer` (HTTP)     | `200 { data: { userId, customerId } }`, `401`, `503`                                                                 | The same for modules outside the app (CRM); see the HTTP interface below.          |

```ts
import { headers } from "next/headers";
import { checkShopPermission } from "@/features/admin-identity/server";

const result = await checkShopPermission(await headers(), "offers:approve");
if (result.kind !== "allowed") return deny(result.kind);
```

Rules: check permissions, never role names. The session is re-read on every call without the cookie cache, so a revoked session or a removed role takes effect on the next request. The user ID comes only from the session. An unknown permission name is `forbidden`. Resource rules (own seller via `SellerMember`, own order via `Customer`) stay in the calling feature.

`resolveShopCustomer` looks up the canonical binding by the server-verified
`User.id` and returns `customerId: null` when the binding is absent. Customer
provisioning stays with `getOrCreateCustomer`. The new read-only export requires
Admin & Identity review before merge.

### Sign-in helpers for Storefront's login pages

Agreed with Storefront on 2026-11-29: **Storefront owns the shared `/login` and `/signup` pages.** There is one login page for everyone, staff included. Admin & Identity provides the parts without their own page, all exported from `@/features/admin-identity` (client-safe):

| Export                                          | Use                                                                                                                                                                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `safeReturnPath(value, fallback = "/")`         | Validate `?next=` on the server before using it. Keeps internal paths only; absolute URLs, `//host`, `\host`, control characters and non-strings fall back to `/`.                                                                      |
| `signInWithEmail(values, returnPath)`           | Call from the login form's submit handler with the form values. Calls `authClient.signIn.email`. Returns `redirect` (navigate to `to`), `invalid` (show `fieldErrors` next to the fields) or `error` (show `message` on the form).      |
| `signUpWithEmail(values, returnPath)`           | Same for signup (`name`, `email`, `password`). Every failure except field rules returns the same `authMessages.signUpFailed` text, so the form does not reveal whether an email is registered.                                          |
| `signInSchema`, `signUpSchema`, password limits | Zod rules the helpers apply (email format, password 8 to 128 characters, name 1 to 100 characters). Better Auth validates again on the server.                                                                                          |
| `SignOutButton`                                 | Client component. Ends the Better Auth session, opens `redirectTo` (internal path, default `/`) and refreshes server data. Accepts the shared `Button` props.                                                                           |
| `AccountNav`                                    | Header control: "Sign in" (to `/login?next=<current page>`) for visitors, `SignOutButton` when signed in. Display only; reads the session in the browser so pages stay static. Pass it as `<ProjectHeader account={<AccountNav />} />`. |
| `withReturnPath(href, path)`                    | `/login` or `/signup` link that keeps a validated return path, e.g. `/login?next=%2Fcart`.                                                                                                                                              |

Rules for the pages: use `authClient` (through the helpers above), validate `?next=` with `safeReturnPath`, keep signup failures generic, keep password fields masked with `autocomplete="current-password"` / `"new-password"`.

```tsx
// Storefront's /login page (Server Component) and its client form
const returnPath = safeReturnPath((await searchParams).next);
// in the form's onSubmit:
const outcome = await signInWithEmail(
  Object.fromEntries(new FormData(event.currentTarget)),
  returnPath,
);
if (outcome.kind === "redirect") {
  router.replace(outcome.to);
  router.refresh();
}
```

**Follow-up:** `AccountNav` is not placed in any header yet. Its "Sign in" link points to `/login`, which does not exist until Storefront's page is merged. Add it to the headers in a separate PR after that.

Limitation: the form stays generic, but Better Auth's `/api/auth/sign-up/email` still answers `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` for a known email. Closing that needs `requireEmailVerification` or `autoSignIn: false` and belongs to the email-verification work.

### One account, permissions for staff

- A staff member and a customer use the same kind of account. Staff rights come from roles (`UserRole`); a staff account can also shop as a customer.
- Show dashboard and back-office links by permission with `checkShopPermission` from `@/features/admin-identity/server`, never by role name.
- Marketing's permissions are `promotions:read` and `promotions:write` (role `marketing_manager`), agreed on 2026-12-02.

### Customer provisioning

Admin & Identity creates the empty `Customer` row; CRM owns and fills its profile, addresses and contacts. Storefront calls `getOrCreateCustomer` on first cart use (and checkout) to get the `customerId` that `Cart` and `Order` require.

- Pass the user ID from `readShopActor`, never one from request input, a form field or a header.
- Concurrent first calls create exactly one row and all return it (unique `Customer.userId`; a lost insert race re-reads the winner's row).
- An existing row is returned unchanged; CRM fields are never overwritten.

```ts
const actor = await readShopActor(await headers());
if (actor.kind !== "authenticated") return deny(actor.kind);
const { customerId } = await getOrCreateCustomer(actor.actor.userId);
```

Modules outside the app (CRM builds in its own repository) forward the user's session cookie to `GET /api/v1/identity/customer` and get the same `{ userId, customerId }`, with the same rules: the user comes only from the session, the first call creates the empty row, an existing row is returned unchanged. A `userId` in the query, a body or a header is ignored. CRM stays the owner of the profile, addresses and contacts and does not create `Customer` rows itself.

Modules with access to the shared database (CRM is expected to read it directly; not yet confirmed) follow these rules:

- Read: `Customer.userId` → `Customer.id`. `userId` is unique, set once and never changed.
- Write: CRM fills profile, addresses and contacts. It never inserts `Customer` rows and never changes `userId`; rows are created only through `getOrCreateCustomer` or `GET /api/v1/identity/customer`.
- No row: the user has not shopped yet. Treat it as "no customer yet" and do not create one.

There is no HTTP lookup of another user's `customerId`; add one (gated by `customers:read`) only if a module without database access needs it.

### Permission catalogue

Migration `20261129120000_admin_identity_permission_catalog` inserts the first rows below; `20261130120000_accounting_permissions` adds `invoices:read` and `invoices:write` for Accounting; `20261130120000_admin_identity_crm_ticket_permissions` adds `tickets:read`, `tickets:write` and `tickets:reply` for CRM; `20261202120000_admin_identity_marketing_promotions` adds `promotions:read` and `promotions:write` for Marketing. [`types/shop-permission.ts`](types/shop-permission.ts) lists the same names and a test keeps both in sync. New permissions need a new migration, an entry in that test's migration list, and Admin & Identity review. Names follow `<resource>:<action>`.

| Permissions                                                                             | Owning module of the resource |
| --------------------------------------------------------------------------------------- | ----------------------------- |
| `users:read`, `roles:read`, `roles:assign`                                              | Admin & Identity              |
| `offers:approve`, `offers:block`, `sellers:verify`, `sellers:suspend`, `products:write` | Marketplace                   |
| `customers:read`, `customer_notes:write`                                                | CRM                           |
| `invoices:read`, `invoices:write`                                                       | Accounting                    |
| `tickets:read`, `tickets:write`, `tickets:reply`                                        | CRM                           |
| `promotions:read`, `promotions:write`                                                   | Marketing                     |

The tickets themselves (model, pages, APIs) belong to CRM; Admin & Identity adds only the permission names and the grants. CRM checks them with `checkShopPermission` or `GET /api/v1/identity/check`. The same holds for Marketing's promotions.

Roles of the first migration, the accounting migration and the marketing migration:

| Role                | Permissions                                                                             |
| ------------------- | --------------------------------------------------------------------------------------- |
| `admin`             | `users:read`, `roles:read`, `roles:assign`                                              |
| `auditor`           | `users:read`, `roles:read`                                                              |
| `moderator`         | `offers:approve`, `offers:block`, `sellers:verify`, `sellers:suspend`, `products:write` |
| `support_agent`     | `customers:read`, `customer_notes:write`                                                |
| `accountant`        | `invoices:read`, `invoices:write`                                                       |
| `marketing_manager` | `promotions:read`, `promotions:write`                                                   |

Seller access is not a role: it comes from `SellerMember`. Staff roles are granted only through an authorized operation, never at signup. Logistics permissions are added once their names are agreed.

### Staff roles per module

Migration `20261130090000_admin_identity_module_staff_roles` adds one role per module, named `<module>_staff`. A role holds only permissions its team has agreed; the others stay empty until the team names its permissions and a new migration adds them. `20261130120000_admin_identity_crm_ticket_permissions` adds the ticket permissions to `crm_staff` (`support_agent` does not get them). `20261130190000_admin_identity_accounting_staff_invoices` gives `accounting_staff` the invoice permissions Accounting agreed for `accountant`. `20261202120000_admin_identity_marketing_promotions` gives `marketing_staff` the promotion permissions Marketing agreed for `marketing_manager`.

| Role                           | Permissions                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `admin_identity_staff`         | `users:read`, `roles:read`, `roles:assign`                                                     |
| `marketplace_staff`            | `offers:approve`, `offers:block`, `sellers:verify`, `sellers:suspend`                          |
| `crm_staff`                    | `customers:read`, `customer_notes:write`, `tickets:read`, `tickets:write`, `tickets:reply`     |
| `storefront_staff`             | none (Storefront is customer-facing and defines no staff permissions)                          |
| `search_recommendations_staff` | open: names not agreed yet                                                                     |
| `logistics_staff`              | open: names not agreed yet (proposed: `logistics:shipments:read`, `logistics:shipments:write`) |
| `accounting_staff`             | `invoices:read`, `invoices:write`                                                              |
| `marketing_staff`              | `promotions:read`, `promotions:write`                                                          |

`products:write` stays with `moderator` until the class names the catalog owner. Open question for CRM: whether tickets replace `customer_notes:write`; it stays until CRM answers.

### Test accounts and reset

The demo story and the class test suite use fixed accounts ([`utils/test-accounts.ts`](utils/test-accounts.ts)): the test customer `customer@test.local` and one staff user `staff-<module>@test.local` per module, holding `<module>_staff`. They all sign in with the password from `IDENTITY_TEST_PASSWORD`, which is never committed. User IDs are generated by Better Auth, carry no prefix and stay the same across resets.

`seedIdentity()` brings them to the known state: every account exists, is verified, signs in with the test password and holds exactly its role (the customer none), and the customer has its `Customer` row. Other accounts and existing sessions are untouched. Three ways to run it, all only with `ENABLE_TEST_RESET=true` and never in production:

| Entry                           | Result                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/identity/reset`   | `200 { data: { accounts: [{ email, userId, roleId }], customerId } }`; `404 NOT_FOUND` when disabled; `503` when not configured or the database fails. |
| `pnpm identity:reset`           | Same from the command line, for the shared class reset.                                                                                                |
| `seedIdentity()` (server entry) | For the shared reset script, if it runs in process.                                                                                                    |

The HTTP reset has no login: it exists only in test environments. Do not set `ENABLE_TEST_RESET` on a shared or deployed environment.

### Shared login fixture for the class test suite

[`tests/e2e/fixtures/identity.ts`](../../../tests/e2e/fixtures/identity.ts) signs each test account in once per Playwright worker and reuses the session, so a step test starts signed in and never signs in twice:

```ts
import { expect, resetIdentity, test } from "./fixtures/identity";

test.beforeAll(async ({ request, baseURL }) => {
  await resetIdentity(request, baseURL!); // identity part of the reset
});

test("step h: the customer asks a question", async ({
  asCustomer,
  asStaff,
}) => {
  const customer = await asCustomer(); // Page, signed in as customer@test.local
  const crm = await asStaff("crm"); // Page, signed in as staff-crm@test.local
});
```

For system tests through the APIs, `sessionCookie(baseURL, email)` returns a `Cookie` header value of a fresh session. `resetIdentity` returns the user IDs and the test customer's `customerId` for other modules' setup.

### Agent sign-in (MCP and API runs)

An agent running the story signs in once at the start and sends the same session with every later call; there is no second login.

1. `POST /api/auth/sign-in/email` with `{ "email": "customer@test.local", "password": "<IDENTITY_TEST_PASSWORD>" }` and an `Origin` header equal to the app origin. The answer sets the `better-auth.session_token` cookie (`__Secure-better-auth.session_token` on HTTPS).
2. Send that cookie with every request to the app's APIs and MCP endpoints. Modules outside the app forward it to `GET /api/v1/identity/session`, `/check` or `/customer`.
3. To act as staff, sign in as `staff-<module>@test.local` in a separate session.

```sh
curl -c jar -H "origin: http://localhost:3000" -H "content-type: application/json" \
  -d '{"email":"staff-crm@test.local","password":"<IDENTITY_TEST_PASSWORD>"}' \
  http://localhost:3000/api/auth/sign-in/email
curl -b jar "http://localhost:3000/api/v1/identity/check?permission=customers:read"
```

The test customer's `customerId` (for example to read its cart or orders):

```sh
curl -c customer-jar -H "origin: http://localhost:3000" -H "content-type: application/json" \
  -d '{"email":"customer@test.local","password":"<IDENTITY_TEST_PASSWORD>"}' \
  http://localhost:3000/api/auth/sign-in/email
curl -b customer-jar http://localhost:3000/api/v1/identity/customer
# {"data":{"userId":"...","customerId":"..."}}
```

### Own account (`/account`)

Every signed-in user (customer or staff) manages their own sign-in at `/account`; a visitor is sent to `/login?next=/account`. Profile data and addresses belong to CRM and are not shown.

- Details: name, email, whether the email is verified, and `SignOutButton`.
- Change password: current and new password (8 to 128 characters). "Sign out all other devices" (on by default) ends every other session of the account and keeps this one. A wrong current password changes nothing.
- Signed-in devices: active sessions, newest first, with "Sign out this session" for every session but the current one.

Server entry points: `readOwnAccount(headers)`, `changeOwnPassword(headers, input)`, `revokeOwnSession(headers, input)`. They take the user from the session, never from input, and never return a session token. A session ID of another account answers `not_found`. Ended sessions are `anonymous` on their next request.

### Accounts and roles (`/admin/users`)

Staff list accounts and grant or revoke roles at `/admin/users`. Roles live only in `UserRole` / `RolePermission`; Better Auth's admin plugin and its role field are not used.

| Who                             | May                                                                        |
| ------------------------------- | -------------------------------------------------------------------------- |
| `users:read` (admin, auditor)   | Open the page, search accounts by email (20 per page)                      |
| `+ roles:read` (admin, auditor) | See each account's roles                                                   |
| `+ roles:assign` (admin)        | Grant and revoke roles. Without `roles:read` the controls stay hidden      |
| Anyone else signed in           | "No access" on the page; every grant or revoke is refused with `forbidden` |
| Not signed in                   | Redirect to `/login?next=%2Fadmin%2Fusers`                                 |

Server operations (`server/index.ts`); each starts with `checkShopPermission` and takes the actor only from the session:

| Operation                    | Input                | Result                                                                                                                                                                                              |
| ---------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listUsers(headers, input)`  | `{ query?, page? }`  | `ok` with `users`, `total`, `page`, `pageSize`, `roles`, `canReadRoles`, `canAssignRoles`; or `unauthenticated`, `forbidden`, `invalid`, `unavailable`                                              |
| `grantRole(headers, input)`  | `{ userId, roleId }` | `done` with `changed` (false when the grant already existed), `unauthenticated` (401), `forbidden` (403), `invalid` (400), `not_found` with `resource: "user" \| "role"` (404), `unavailable` (503) |
| `revokeRole(headers, input)` | `{ userId, roleId }` | As `grantRole`, plus `last_role_admin` (409): the revoke would leave no account holding `roles:assign`. Nothing is changed.                                                                         |

Rules:

- A removed role stops applying on the account's next request, because `checkShopPermission` re-reads the grants.
- The last holder of `roles:assign` cannot be removed, including by themselves. Role changes take a PostgreSQL advisory lock, so two admins revoking each other at once cannot both succeed.
- Every grant or revoke attempt writes one JSON log line `admin_identity.role_change` with `actor` (`{ type: "user", userId }`, `userId: null` when refused before the session was known, or `{ type: "operator" }` for the CLI), `subjectUserId`, `roleId`, `action` (`grant` / `revoke`) and `outcome` (`granted`, `revoked`, `unchanged`, `forbidden`, `unauthenticated`, `invalid`, `not_found`, `last_role_admin`, `unavailable`). IDs only, no email. There is no audit table yet.

### First admin (bootstrap CLI)

No one can use `/admin/users` until an account holds `roles:assign`. Whoever operates the database grants the first role:

```sh
pnpm identity:grant <email> <role>    # e.g. pnpm identity:grant ops@example.org admin
```

- The account must exist (sign up first). The email is matched case-insensitively; the role must be in the catalogue.
- It uses `DATABASE_URL` from the environment or `.env`. Run it only against a database you are authorized to change; for the shared database that is the maintainer.
- Idempotent: it prints `Granted …` or `Unchanged: … already has role …` and exits 0. An unknown account or role exits 1, malformed input exits 2. Each run writes the audit line with `actor: { type: "operator" }`.
- Further roles are granted on `/admin/users`, not with the CLI.

### HTTP interface for modules outside the app

One login for every module: a process outside the Next.js app (the Logistics service, an MCP agent, a test) forwards the caller's Better Auth session cookie and asks Admin & Identity. There is no shared secret. The contract, with exact fields, error codes and changelog, is [`api/openapi.yaml`](api/openapi.yaml) (version 1.1.0). Additions raise the minor version; a breaking change needs the consent of every consuming team.

| Operation                                      | Result                                                                                                                                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/identity/session`                 | `200 { data: { userId, emailVerified } }`, `401 UNAUTHENTICATED` (missing, expired or revoked session), `503 IDENTITY_UNAVAILABLE`. Never returns the session token.                                                                   |
| `GET /api/v1/identity/check?permission=<name>` | `200 { data: { permission, actor } }`, `400 INVALID_INPUT` (missing or blank name), `401 UNAUTHENTICATED`, `403 FORBIDDEN` (no grant or unknown name), `503 IDENTITY_UNAVAILABLE`.                                                     |
| `GET /api/v1/identity/customer` (since 1.1.0)  | `200 { data: { userId, customerId } }` for the signed-in user, creating the empty `Customer` row on first use; `401 UNAUTHENTICATED`; `503 IDENTITY_UNAVAILABLE` (session check or database). No user ID is accepted from the request. |

Errors use `{ error: { code, message } }`; every answer is `Cache-Control: no-store`. Code inside the app keeps calling `readShopActor` and `checkShopPermission` directly and does not fetch its own HTTP endpoint.

### External Identity adapter (being retired)

`readIdentitySession(request)` and `checkIdentityPermission(request, permission)` forward only the external `erp_access_token` cookie to `ADMIN_IDENTITY_API_URL` (`GET /auth/session`, `GET /auth/check`). Replacement: `checkShopPermission` inside the app, the HTTP interface above outside it. The adapter is removed once Marketing and Marketplace have switched; until then it stays unchanged.

## Week status and demo

- [Status report](docs/status-report.md) of the "Finished, Tested ERP" week: which steps work, which do not, and why.
- [Live demo of story step a](docs/demo-step-a.md): reset, one login, hand-over.

## Verification

### Run the Admin & Identity tests

| What                                      | Command                                                                                                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests (no database)                  | `pnpm test admin-identity`                                                                                                                                                             |
| HTTP seam and contract against PostgreSQL | `ADMIN_IDENTITY_TEST_DATABASE_URL=<disposable local URL> pnpm test admin-identity`                                                                                                     |
| Step a in the browser (Playwright)        | start the app with the test variables below, then `IDENTITY_E2E=1 PLAYWRIGHT_BASE_URL=<app URL> IDENTITY_TEST_PASSWORD=<same password> pnpm test:e2e identity-step-a identity-account` |

A disposable database for the database tests and the app:

```sh
docker run -d --rm --name shop-identity-pg -e POSTGRES_USER=shop -e POSTGRES_PASSWORD=shop \
  -e POSTGRES_DB=shop_identity -p 127.0.0.1:55434:5432 postgres:17-alpine
DATABASE_URL=postgresql://shop:shop@localhost:55434/shop_identity pnpm db:deploy
```

The app for the browser tests needs `DATABASE_URL` (that database), `BETTER_AUTH_URL` (its own origin), `BETTER_AUTH_SECRET`, `ENABLE_TEST_RESET=true`, `IDENTITY_TEST_PASSWORD` and `LOGISTICS_STAFF_EMAILS=staff-logistics@test.local`. Use `pnpm dev` or a build started with `NODE_ENV=test`: with `NODE_ENV=production` the reset is always off. The two browser specs (`identity-step-a`, `identity-account`) run only with `IDENTITY_E2E=1`, like Marketing's `MARKETING_E2E=1`: CI has no database, so `pnpm test:e2e` skips them there. Within a run, the two tests of the shared `/login` page (Storefront's page, built with our helpers) skip themselves only when the page is missing.

The database tests share one database, so their files run one after another when `ADMIN_IDENTITY_TEST_DATABASE_URL` is set.

### What the tests cover

`pnpm test` runs `tests/shop-actor.test.ts` (anonymous, revoked session, no grant, grant, removed grant, forged user ID, unknown permission, store failure), `tests/permission-catalog.test.ts`, `tests/safe-return-path.test.ts` (allowed paths and open-redirect attempts), `tests/submit-credentials.test.ts` (redirect, wrong password, generic signup failure, field rules, rate limit, outage, authClient wrappers), `tests/customer-provisioning.test.ts` (create, existing row, lost race, database error) and `tests/role-admin.test.ts` (role changes and listing with the repository mocked: refused without `roles:assign`, forged actor, invalid input, unknown user or role, last holder, repeated grant, audit lines, CLI input). `tests/customer-provisioning.db.test.ts` checks the same rules and 20 concurrent first calls against a disposable PostgreSQL; see the file header for the Docker command and `ADMIN_IDENTITY_TEST_DATABASE_URL`. Apply the migration to a disposable database with `pnpm db:deploy`.

`tests/role-admin.db.test.ts` checks the same rules against real PostgreSQL: grant `moderator` → `offers:approve` allowed, revoke → forbidden, no row changed when refused, the last `roles:assign` holder, the advisory lock and a repeated bootstrap grant. It is skipped unless `ADMIN_IDENTITY_TEST_DATABASE_URL` is set, and it **deletes every role grant** in that database, so point it only at a disposable local one:

```sh
docker run -d --rm --name shop-user-admin-pg -e POSTGRES_USER=shop -e POSTGRES_PASSWORD=shop \
  -e POSTGRES_DB=shop_user_admin -p 127.0.0.1:55433:5432 postgres:17-alpine
DATABASE_URL=postgresql://shop:shop@localhost:55433/shop_user_admin pnpm db:deploy
ADMIN_IDENTITY_TEST_DATABASE_URL=postgresql://shop:shop@localhost:55433/shop_user_admin pnpm test role-admin
docker stop shop-user-admin-pg
```

`tests/identity-customer.db.test.ts` tests `GET /api/v1/identity/customer` the same way: no session (401, nothing created), ten concurrent first calls create one `Customer` row and all return it, an existing row (with a CRM field set) is returned unchanged, a `userId` query parameter is ignored, and the seeded `customer@test.local` gets the `customerId` from `seedIdentity`.

`tests/identity-api.db.test.ts` and `tests/identity-reset.db.test.ts` test the HTTP interface with real Better Auth against PostgreSQL: signed in, no session, revoked session, grant, no grant, unknown permission, missing parameter; the reset without the flag, in production, without a password, twice in a row, after drift (extra grant, changed password) and next to an account that is not a test account. Every response is validated against `api/openapi.yaml` (`tests/identity-contract.ts`). `tests/crm-ticket-permissions.db.test.ts` checks after `seedIdentity` that `/check` answers 200 for `staff-crm@test.local` on `tickets:read`, `tickets:write` and `tickets:reply`, 403 for the test customer and other modules' staff, and 401 without a session. `tests/identity-api.test.ts` covers the store-down cases (session check and database for the customer endpoint), the 401/503/200 mapping of the customer endpoint, a forged `userId` in its query or headers, and the contract checker itself.

`tests/own-account.db.test.ts` checks `/account` against PostgreSQL: no tokens in the result, no session, wrong current password (old password still works), too short new password, change with other devices signed out (this session stays), signing out one other session but not the current one, and another account's session. `tests/e2e/identity-account.spec.ts` covers the redirect, the page and the wrong-password error in the browser.

`tests/e2e/identity-step-a.spec.ts` is story step a in the browser: one sign-in accepted by Admin & Identity and Logistics, the back office for staff with the permission, the customer without staff permissions, no session (401 and redirect to `/login`), a wrong password, and the shared login page once it exists.

## Ownership

The matching class team owns this area. GitHub handles and reviewers will be assigned after class agreement.

## Local moderation demo

Start the separate Admin & Identity service before opening its [Admin panel](http://localhost:8000/admin/) or [API explorer](http://localhost:8000/docs). These local addresses are for the Search integration demo. See the [moderation flow draft](../../../docs/search-recommendations/exercises/cross-module-flow/flow.md) and the [Search API contract](../../../docs/search-recommendations/API-CONTRACT.md) for the handoff.

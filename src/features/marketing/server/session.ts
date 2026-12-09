import "server-only";

import { checkShopPermission } from "@/features/admin-identity/server";

// Who may use Marketing's back office. Two modes (MARKETING_AUTH_MODE):
// - "identity" (default): the shared shop login. Admin & Identity's checkShopPermission reads the
//   Better Auth session and the user's roles in the shared database. Reading needs promotions:read,
//   changing needs promotions:write; the marketing_manager and marketing_staff roles have both.
//   Admins grant the role on /admin/users.
// - "local": a Better Auth session whose email is listed in MARKETING_MANAGER_EMAILS.
//   For local runs and system tests without granted roles.
// Never trust a browser-supplied role: both modes decide on the server.

export type MarketingPermission = "promotions:read" | "promotions:write";

export type ManagerCheck =
  { ok: true } | { ok: false; status: 401 | 403 | 503 };

async function checkLocal(headers: Headers): Promise<ManagerCheck> {
  const { auth } = await import("@/server/auth");
  const session = await auth.api.getSession({ headers });
  if (!session) return { ok: false, status: 401 };
  const allowed = (process.env.MARKETING_MANAGER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(session.user.email.toLowerCase())
    ? { ok: true }
    : { ok: false, status: 403 };
}

async function checkShopLogin(
  headers: Headers,
  permission: MarketingPermission,
): Promise<ManagerCheck> {
  const result = await checkShopPermission(headers, permission);
  switch (result.kind) {
    case "allowed":
      return { ok: true };
    case "unauthenticated":
      return { ok: false, status: 401 };
    case "forbidden":
      return { ok: false, status: 403 };
    default:
      return { ok: false, status: 503 };
  }
}

export function checkMarketingManager(
  headers: Headers,
  permission: MarketingPermission,
): Promise<ManagerCheck> {
  return process.env.MARKETING_AUTH_MODE === "local"
    ? checkLocal(headers)
    : checkShopLogin(headers, permission);
}

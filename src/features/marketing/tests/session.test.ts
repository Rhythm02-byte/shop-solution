import { afterEach, describe, expect, it, vi } from "vitest";
import { checkShopPermission } from "@/features/admin-identity/server";
import { auth } from "@/server/auth";
import { checkMarketingManager } from "../server/session";

vi.mock("@/features/admin-identity/server", () => ({
  checkShopPermission: vi.fn(),
}));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));

const headers = () => new Headers({ cookie: "better-auth.session_token=t" });
const session = (email: string) => ({ user: { email } }) as never;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("identity mode (default): the shared shop login", () => {
  it.each([
    ["allowed", { ok: true }],
    ["unauthenticated", { ok: false, status: 401 }],
    ["forbidden", { ok: false, status: 403 }],
    ["unavailable", { ok: false, status: 503 }],
  ] as const)("maps %s", async (kind, expected) => {
    vi.mocked(checkShopPermission).mockResolvedValue({ kind } as never);
    expect(await checkMarketingManager(headers(), "promotions:write")).toEqual(
      expected,
    );
  });

  it.each(["promotions:read", "promotions:write"] as const)(
    "asks Admin & Identity for %s with the request's headers",
    async (permission) => {
      vi.mocked(checkShopPermission).mockResolvedValue({
        kind: "allowed",
      } as never);
      const sent = headers();
      await checkMarketingManager(sent, permission);
      expect(checkShopPermission).toHaveBeenCalledWith(sent, permission);
      expect(auth.api.getSession).not.toHaveBeenCalled();
    },
  );
});

describe("local mode: Better Auth session + MARKETING_MANAGER_EMAILS", () => {
  it("is 401 without a session", async () => {
    vi.stubEnv("MARKETING_AUTH_MODE", "local");
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    expect(await checkMarketingManager(headers(), "promotions:write")).toEqual({
      ok: false,
      status: 401,
    });
  });

  it("allows a listed email (case-insensitive) and forbids others", async () => {
    vi.stubEnv("MARKETING_AUTH_MODE", "local");
    vi.stubEnv(
      "MARKETING_MANAGER_EMAILS",
      " manager@shop.test , other@shop.test",
    );
    vi.mocked(auth.api.getSession).mockResolvedValue(
      session("Manager@Shop.test"),
    );
    expect(await checkMarketingManager(headers(), "promotions:write")).toEqual({
      ok: true,
    });
    vi.mocked(auth.api.getSession).mockResolvedValue(
      session("customer@shop.test"),
    );
    expect(await checkMarketingManager(headers(), "promotions:write")).toEqual({
      ok: false,
      status: 403,
    });
  });

  it("forbids everyone when the list is empty", async () => {
    vi.stubEnv("MARKETING_AUTH_MODE", "local");
    vi.mocked(auth.api.getSession).mockResolvedValue(
      session("manager@shop.test"),
    );
    expect(await checkMarketingManager(headers(), "promotions:write")).toEqual({
      ok: false,
      status: 403,
    });
  });
});

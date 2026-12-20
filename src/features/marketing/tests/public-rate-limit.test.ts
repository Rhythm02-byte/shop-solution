import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const counters = vi.hoisted(() => ({ upsert: vi.fn(), deleteMany: vi.fn() }));
vi.mock("@/server/db", () => ({ db: { marketingRateLimit: counters } }));

import { checkPublicRateLimit } from "../server/actions/check-public-rate-limit";

const now = new Date("2026-12-20T12:00:15Z");
const request = (ip: string) =>
  new Request("http://localhost/m/c/c1", {
    headers: { "x-vercel-forwarded-for": ip, "x-forwarded-for": ip },
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VERCEL", "");
  const counts = new Map<string, number>();
  counters.upsert.mockImplementation(async ({ where, create, update }) => {
    const count = counts.has(where.key)
      ? counts.get(where.key)! + update.count.increment
      : create.count;
    counts.set(where.key, count);
    return { count };
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("Marketing public rate limits", () => {
  it.each([
    ["click", 30],
    ["conversion", 30],
    ["assignment", 120],
    ["event", 60],
    ["subscribe", 30],
  ] as const)(
    "limits %s after %i requests, and resets at the next minute",
    async (operation, limit) => {
      for (let n = 0; n < limit; n++)
        expect(
          await checkPublicRateLimit(request("192.0.2.1"), operation, now),
        ).toBeNull();
      const blocked = await checkPublicRateLimit(
        request("192.0.2.2"),
        operation,
        now,
      );
      expect(blocked?.status).toBe(429);
      expect(blocked?.headers.get("retry-after")).toBe("45");
      expect(await blocked?.json()).toMatchObject({
        error: { code: "rate_limited" },
      });
      expect(
        await checkPublicRateLimit(
          request("192.0.2.1"),
          operation,
          new Date("2026-12-20T12:01:00Z"),
        ),
      ).toBeNull();
    },
  );

  it("uses distinct hashed client buckets only for Vercel's trusted header", async () => {
    vi.stubEnv("VERCEL", "1");
    for (let n = 0; n < 30; n++)
      await checkPublicRateLimit(request("192.0.2.1"), "click", now);
    expect(
      (await checkPublicRateLimit(request("192.0.2.1"), "click", now))?.status,
    ).toBe(429);
    expect(
      await checkPublicRateLimit(request("192.0.2.2"), "click", now),
    ).toBeNull();
    expect(
      await checkPublicRateLimit(request("192.0.2.1"), "conversion", now),
    ).toBeNull();
    expect(counters.upsert.mock.calls[0][0].where.key).not.toContain(
      "192.0.2.1",
    );
  });

  it("refuses a public write when its counter cannot be checked", async () => {
    counters.upsert.mockRejectedValue(new Error("offline"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      expect(
        (await checkPublicRateLimit(request("192.0.2.1"), "event", now))
          ?.status,
      ).toBe(503);
    } finally {
      consoleError.mockRestore();
    }
  });
});

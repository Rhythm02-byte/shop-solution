import { createHash, randomBytes } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";

const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;

vi.mock("@/server/db", async () => {
  const url = process.env.MARKETING_TEST_DATABASE_URL;
  if (!url) return { db: {} };
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1"].includes(host))
    throw new Error("Marketing tests require a disposable local database.");
  const { PrismaClient } = await import("@/generated/prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  return {
    db: new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) }),
  };
});

import { db } from "@/server/db";
import { checkPublicRateLimit } from "../server/actions/check-public-rate-limit";

afterAll(async () => {
  if (databaseUrl) await db.$disconnect();
});

it.skipIf(!databaseUrl)(
  "atomically limits concurrent public tracking calls using PostgreSQL",
  async () => {
    vi.stubEnv("VERCEL", "1");
    const suffix = randomBytes(8).toString("hex").match(/.{4}/g)!.join(":");
    const ip = "2001:db8:0:0:" + suffix;
    const request = new Request("http://localhost/m/c/test", {
      headers: { "x-vercel-forwarded-for": ip },
    });
    const now = new Date();
    const windowEnd = (Math.floor(now.getTime() / 60_000) + 1) * 60_000;
    const key =
      "click:" +
      createHash("sha256").update(ip).digest("hex") +
      ":" +
      windowEnd;
    try {
      const results = await Promise.all(
        Array.from({ length: 40 }, () =>
          checkPublicRateLimit(request, "click", now),
        ),
      );
      expect(results.filter((result) => result === null)).toHaveLength(30);
      expect(results.filter((result) => result?.status === 429)).toHaveLength(
        10,
      );
      expect(
        await db.marketingRateLimit.findUnique({ where: { key } }),
      ).toMatchObject({ count: 40 });
    } finally {
      await db.marketingRateLimit.deleteMany({ where: { key } });
      vi.unstubAllEnvs();
    }
  },
);

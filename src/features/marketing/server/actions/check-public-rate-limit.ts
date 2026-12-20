import "server-only";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { db } from "@/server/db";
import { fail } from "../../utils/http";

const limits = {
  click: 30,
  assignment: 120,
  conversion: 30,
  event: 60,
  subscribe: 30,
} as const;

type Operation = keyof typeof limits;
const MINUTE = 60_000;
let lastCleanupWindow = 0;

// Vercel overwrites this header with the client IP. Outside Vercel, use a shared
// bucket so arbitrary user-supplied forwarding headers cannot bypass the limit.
function clientKey(request: Request) {
  const ip =
    process.env.VERCEL === "1"
      ? request.headers.get("x-vercel-forwarded-for")?.trim()
      : undefined;
  return ip && isIP(ip)
    ? createHash("sha256").update(ip).digest("hex")
    : "shared";
}

/** Atomic, database-backed fixed windows work across multiple application instances. */
export async function checkPublicRateLimit(
  request: Request,
  operation: Operation,
  now = new Date(),
): Promise<Response | null> {
  const windowEnd = (Math.floor(now.getTime() / MINUTE) + 1) * MINUTE;
  const key = `${operation}:${clientKey(request)}:${windowEnd}`;
  try {
    // Drop expired windows once per minute per running instance.
    if (lastCleanupWindow < windowEnd) {
      await db.marketingRateLimit.deleteMany({
        where: { expiresAt: { lte: now } },
      });
      lastCleanupWindow = windowEnd;
    }
    const { count } = await db.marketingRateLimit.upsert({
      where: { key },
      create: { key, count: 1, expiresAt: new Date(windowEnd) },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
    if (count <= limits[operation]) return null;
    const response = fail(
      429,
      "rate_limited",
      "Too many requests. Please try again shortly.",
    );
    response.headers.set(
      "Retry-After",
      String(Math.max(1, Math.ceil((windowEnd - now.getTime()) / 1000))),
    );
    return response;
  } catch (error) {
    console.error(
      "[marketing] Rate limit unavailable",
      operation,
      error instanceof Error ? error.name : "UnknownError",
    );
    return fail(503, "rate_limit_unavailable", "Please try again shortly.");
  }
}

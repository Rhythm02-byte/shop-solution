import "server-only";

import { db } from "@/server/db";
import { countedOrders } from "../../utils/counted-orders";
import { ok } from "../../utils/http";
import { fromMinor, toJson } from "../../utils/money";
import { asManager } from "./api-handlers";

const DAY = 24 * 60 * 60 * 1000;

/** Marketing's key numbers at `now`. Trusted server callers check the permission themselves. */
export async function getKpis(now = new Date()) {
  const since = (days: number) => new Date(now.getTime() - days * DAY);
  const [codes, redemptions, confirmedSubscribers, attributions] =
    await Promise.all([
      // A code a customer could use now: switched on, inside its dates and not used up.
      db.discountCode.findMany({
        where: {
          active: true,
          promotion: {
            active: true,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gte: now } }],
          },
        },
        select: {
          maxUses: true,
          _count: {
            select: {
              applications: {
                where: {
                  reversedAt: null,
                  order: { status: { not: "CANCELLED" } },
                },
              },
            },
          },
        },
      }),
      db.orderDiscount.count({
        where: {
          codeId: { not: null },
          reversedAt: null,
          appliedAt: { gte: since(7), lte: now },
          order: { status: { not: "CANCELLED" } },
        },
      }),
      db.newsletterSubscriber.count({ where: { status: "subscribed" } }),
      db.marketingAttribution.findMany({ select: { orderId: true } }),
    ]);
  const revenue = await db.order.aggregate({
    where: {
      ...countedOrders,
      id: { in: attributions.map((a) => a.orderId) },
      placedAt: { gte: since(30), lte: now },
    },
    _sum: { grandTotalMinor: true },
  });
  return {
    activeCodes: codes.filter(
      (code) =>
        code.maxUses === null || code._count.applications < code.maxUses,
    ).length,
    redemptionsLast7Days: redemptions,
    confirmedSubscribers,
    campaignRevenueLast30Days: toJson(
      fromMinor(revenue._sum.grandTotalMinor ?? 0),
    ),
    currency: "EUR" as const,
    generatedAt: now.toISOString(),
  };
}

// GET /kpis
export function getKpisHandler(request: Request) {
  return asManager(request, "promotions:read", async () => ok(await getKpis()));
}

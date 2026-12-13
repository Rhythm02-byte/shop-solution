import "server-only";

import { db } from "@/server/db";
import { ok } from "../../utils/http";
import { fromMinor, toJson } from "../../utils/money";
import { asManager } from "./api-handlers";

/**
 * Per campaign, newest first: emails, clicks, and the credited orders. Order amounts are read
 * now, so a cancelled order drops out without an event. EUR only, like the shop.
 */
export async function listCampaignReports(id?: string) {
  const campaigns = await db.marketingCampaign.findMany({
    where: id ? { campaignId: id } : {},
    include: { campaign: true },
    orderBy: { createdAt: "desc" },
  });
  const where = { campaignId: { in: campaigns.map((c) => c.campaignId) } };
  const [emails, clicks, attributions] = await Promise.all([
    db.marketingOutboxEmail.groupBy({
      by: ["campaignId"],
      where,
      _count: { _all: true, openedAt: true },
    }),
    db.marketingCampaignClick.findMany({
      where,
      select: { campaignId: true, subscriberId: true },
    }),
    db.marketingAttribution.findMany({ where }),
  ]);
  const orders = await db.order.findMany({
    where: {
      id: { in: attributions.map((a) => a.orderId) },
      status: { not: "CANCELLED" },
      currency: "EUR",
    },
    select: { id: true, grandTotalMinor: true, discountTotalMinor: true },
  });
  return campaigns.map((c) => {
    const own = clicks.filter((k) => k.campaignId === c.campaignId);
    const ids = new Set(
      attributions
        .filter((a) => a.campaignId === c.campaignId)
        .map((a) => a.orderId),
    );
    const credited = orders.filter((o) => ids.has(o.id));
    const sum = (key: "grandTotalMinor" | "discountTotalMinor") =>
      toJson(fromMinor(credited.reduce((total, o) => total + o[key], 0)));
    return {
      campaignId: c.campaignId,
      name: c.campaign.name,
      status: c.status,
      sentAt: c.sentAt?.toISOString() ?? null,
      emailsSent:
        emails.find((e) => e.campaignId === c.campaignId)?._count._all ?? 0,
      opens:
        emails.find((e) => e.campaignId === c.campaignId)?._count.openedAt ?? 0,
      clicks: own.length,
      uniqueClicks: new Set(own.flatMap((k) => k.subscriberId ?? [])).size,
      orders: credited.length,
      revenue: sum("grandTotalMinor"),
      discountGiven: sum("discountTotalMinor"),
      currency: "EUR",
    };
  });
}

// GET /campaigns/reports
export function listCampaignReportsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    ok(await listCampaignReports()),
  );
}

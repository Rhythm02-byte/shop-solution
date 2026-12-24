import "server-only";

import { db } from "@/server/db";
import { countedOrders } from "../../utils/counted-orders";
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
  if (!campaigns.length) return [];
  const where = { campaignId: { in: campaigns.map((c) => c.campaignId) } };
  const [emails, clicks, attributions] = await Promise.all([
    db.marketingOutboxEmail.groupBy({
      by: ["campaignId"],
      where,
      _count: { _all: true, openedAt: true },
    }),
    db.marketingCampaignClick.groupBy({
      by: ["campaignId", "subscriberId"],
      where,
      _count: { _all: true },
    }),
    db.marketingAttribution.findMany({
      where,
      select: { campaignId: true, orderId: true },
    }),
  ]);
  const orders = await db.order.findMany({
    where: {
      id: { in: attributions.map((a) => a.orderId) },
      ...countedOrders,
    },
    select: { id: true, grandTotalMinor: true, discountTotalMinor: true },
  });
  const emailCounts = new Map(
    emails.map((email) => [email.campaignId, email._count]),
  );
  const clickCounts = new Map<
    string,
    { clicks: number; uniqueClicks: number }
  >();
  const orderTotals = new Map<
    string,
    { orders: number; revenue: number; discount: number }
  >();
  for (const click of clicks) {
    const count = clickCounts.get(click.campaignId) ?? {
      clicks: 0,
      uniqueClicks: 0,
    };
    count.clicks += click._count._all;
    if (click.subscriberId !== null) count.uniqueClicks++;
    clickCounts.set(click.campaignId, count);
  }
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  for (const attribution of attributions) {
    const order = ordersById.get(attribution.orderId);
    if (!order) continue;
    const totals = orderTotals.get(attribution.campaignId) ?? {
      orders: 0,
      revenue: 0,
      discount: 0,
    };
    totals.orders++;
    totals.revenue += order.grandTotalMinor;
    totals.discount += order.discountTotalMinor;
    orderTotals.set(attribution.campaignId, totals);
  }
  return campaigns.map((c) => {
    const email = emailCounts.get(c.campaignId);
    const click = clickCounts.get(c.campaignId);
    const totals = orderTotals.get(c.campaignId);
    return {
      campaignId: c.campaignId,
      name: c.campaign.name,
      status: c.status,
      sentAt: c.sentAt?.toISOString() ?? null,
      emailsSent: email?._all ?? 0,
      opens: email?.openedAt ?? 0,
      clicks: click?.clicks ?? 0,
      uniqueClicks: click?.uniqueClicks ?? 0,
      orders: totals?.orders ?? 0,
      revenue: toJson(fromMinor(totals?.revenue ?? 0)),
      discountGiven: toJson(fromMinor(totals?.discount ?? 0)),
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

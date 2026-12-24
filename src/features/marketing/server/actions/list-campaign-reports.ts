import "server-only";

import { db } from "@/server/db";
import { campaignRoi } from "../../utils/campaign-roi";
import { countedOrders } from "../../utils/counted-orders";
import { ok } from "../../utils/http";
import { fromMinor, toJson } from "../../utils/money";
import { asManager } from "./api-handlers";

/**
 * Per campaign, newest first: emails, clicks, the credited orders and the ROI. Order amounts are
 * read now, so a cancelled order drops out without an event. EUR only, like the shop.
 * Accounting's invoice total is used once an order has its invoice, the order total until then.
 * Refunds are Accounting's records too. Marketing only reads both.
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
    select: {
      id: true,
      grandTotalMinor: true,
      discountTotalMinor: true,
      invoice: { select: { grossMinor: true } },
      payments: { select: { refunds: { select: { amountMinor: true } } } },
    },
  });
  const emailCounts = new Map(
    emails.map((email) => [email.campaignId, email._count]),
  );
  const clickCounts = new Map<
    string,
    { clicks: number; uniqueClicks: number }
  >();
  const noOrders = {
    orders: 0,
    invoiced: 0,
    revenue: 0,
    discount: 0,
    refunds: 0,
  };
  const orderTotals = new Map<string, typeof noOrders>();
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
    const totals = orderTotals.get(attribution.campaignId) ?? { ...noOrders };
    totals.orders++;
    if (order.invoice) totals.invoiced++;
    totals.revenue += order.invoice?.grossMinor ?? order.grandTotalMinor;
    totals.discount += order.discountTotalMinor;
    for (const payment of order.payments)
      for (const refund of payment.refunds)
        totals.refunds += refund.amountMinor;
    orderTotals.set(attribution.campaignId, totals);
  }
  return campaigns.map((c) => {
    const email = emailCounts.get(c.campaignId);
    const click = clickCounts.get(c.campaignId);
    const totals = orderTotals.get(c.campaignId) ?? noOrders;
    const roi = campaignRoi({
      grossMinor: totals.revenue + totals.discount,
      discountMinor: totals.discount,
      refundsMinor: totals.refunds,
      costMinor: c.costMinor,
    });
    return {
      campaignId: c.campaignId,
      name: c.campaign.name,
      status: c.status,
      sentAt: c.sentAt?.toISOString() ?? null,
      emailsSent: email?._all ?? 0,
      opens: email?.openedAt ?? 0,
      clicks: click?.clicks ?? 0,
      uniqueClicks: click?.uniqueClicks ?? 0,
      orders: totals.orders,
      revenue: toJson(fromMinor(totals.revenue)),
      discountGiven: toJson(fromMinor(totals.discount)),
      refunds: toJson(fromMinor(totals.refunds)),
      netRevenue: toJson(fromMinor(roi.netRevenueMinor)),
      cost: c.costMinor === null ? null : toJson(fromMinor(c.costMinor)),
      roiPercent: roi.roiPercent,
      invoicedOrders: totals.invoiced,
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

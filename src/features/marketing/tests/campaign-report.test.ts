import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
const db = vi.hoisted(() => ({
  marketingCampaign: { findMany: vi.fn() },
  marketingOutboxEmail: { groupBy: vi.fn() },
  marketingCampaignClick: { groupBy: vi.fn() },
  marketingAttribution: { findMany: vi.fn() },
  order: { findMany: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { listCampaignReports } from "../server/actions/list-campaign-reports";

describe("campaign reports", () => {
  it("counts emails, clicks, people and credited orders, without cancelled ones", async () => {
    db.marketingCampaign.findMany.mockResolvedValue([
      {
        campaignId: "c1",
        status: "sent",
        costMinor: null,
        campaign: { name: "Winter" },
      },
      {
        campaignId: "c2",
        status: "sent",
        costMinor: null,
        campaign: { name: "Spring" },
      },
    ]);
    db.marketingOutboxEmail.groupBy.mockResolvedValue([
      { campaignId: "c1", _count: { _all: 3 } },
    ]);
    db.marketingCampaignClick.groupBy.mockResolvedValue([
      { campaignId: "c1", subscriberId: "s1", _count: { _all: 2 } },
      { campaignId: "c1", subscriberId: null, _count: { _all: 1 } },
      { campaignId: "c2", subscriberId: "s2", _count: { _all: 4 } },
    ]);
    db.marketingAttribution.findMany.mockResolvedValue([
      { campaignId: "c1", orderId: "o1" },
      { campaignId: "c2", orderId: "cancelled" },
    ]);
    db.order.findMany.mockResolvedValue([
      {
        id: "o1",
        grandTotalMinor: 5990,
        discountTotalMinor: 500,
        invoice: null,
        payments: [],
      },
    ]);
    const reports = await listCampaignReports();
    expect(reports[0]).toMatchObject({
      emailsSent: 3,
      clicks: 3,
      uniqueClicks: 1,
      orders: 1,
      revenue: 59.9,
      discountGiven: 5,
    });
    expect(reports[1]).toMatchObject({
      campaignId: "c2",
      clicks: 4,
      uniqueClicks: 1,
      orders: 0,
      revenue: 0,
      discountGiven: 0,
    });
    expect(db.order.findMany.mock.calls[0][0].where.status).toEqual({
      not: "CANCELLED",
    });
  });
});

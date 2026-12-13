import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
const db = vi.hoisted(() => ({
  marketingCampaign: { findMany: vi.fn() },
  marketingOutboxEmail: { groupBy: vi.fn() },
  marketingCampaignClick: { findMany: vi.fn() },
  marketingAttribution: { findMany: vi.fn() },
  order: { findMany: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { listCampaignReports } from "../server/actions/list-campaign-reports";

describe("campaign reports", () => {
  it("counts emails, clicks, people and credited orders, without cancelled ones", async () => {
    db.marketingCampaign.findMany.mockResolvedValue([
      { campaignId: "c1", status: "sent", campaign: { name: "Winter" } },
    ]);
    db.marketingOutboxEmail.groupBy.mockResolvedValue([
      { campaignId: "c1", _count: { _all: 3 } },
    ]);
    db.marketingCampaignClick.findMany.mockResolvedValue([
      { campaignId: "c1", subscriberId: "s1" },
      { campaignId: "c1", subscriberId: "s1" },
      { campaignId: "c1", subscriberId: null },
    ]);
    db.marketingAttribution.findMany.mockResolvedValue([
      { campaignId: "c1", orderId: "o1" },
    ]);
    db.order.findMany.mockResolvedValue([
      { id: "o1", grandTotalMinor: 5990, discountTotalMinor: 500 },
    ]);
    expect((await listCampaignReports())[0]).toMatchObject({
      emailsSent: 3,
      clicks: 3,
      uniqueClicks: 1,
      orders: 1,
      revenue: 59.9,
      discountGiven: 5,
    });
    expect(db.order.findMany.mock.calls[0][0].where.status).toEqual({
      not: "CANCELLED",
    });
  });
});

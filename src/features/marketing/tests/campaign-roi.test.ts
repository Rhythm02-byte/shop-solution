import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({
  marketingCampaign: { findMany: vi.fn(), updateMany: vi.fn() },
  marketingOutboxEmail: { groupBy: vi.fn() },
  marketingCampaignClick: { groupBy: vi.fn() },
  marketingAttribution: { findMany: vi.fn() },
  order: { findMany: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { listCampaignReports } from "../server/actions/list-campaign-reports";
import { setCampaignCostHandler } from "../server/actions/set-campaign-cost";
import { campaignRoi } from "../utils/campaign-roi";

const context = { params: Promise.resolve({ id: "c1" }) };
const put = (body: unknown) =>
  setCampaignCostHandler(
    new Request("http://localhost/api/v1/marketing/campaigns/c1/cost", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
    context,
  );
const order = (id: string, extra = {}) => ({
  id,
  grandTotalMinor: 9000,
  discountTotalMinor: 1000,
  invoice: null,
  payments: [{ refunds: [] }],
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ ok: true });
  db.marketingCampaign.findMany.mockResolvedValue([
    {
      campaignId: "c1",
      status: "sent",
      costMinor: 5000,
      campaign: { name: "Winter" },
    },
  ]);
  db.marketingCampaign.updateMany.mockResolvedValue({ count: 1 });
  db.marketingOutboxEmail.groupBy.mockResolvedValue([]);
  db.marketingCampaignClick.groupBy.mockResolvedValue([]);
  db.marketingAttribution.findMany.mockResolvedValue([
    { campaignId: "c1", orderId: "o1" },
    { campaignId: "c1", orderId: "o2" },
  ]);
  db.order.findMany.mockResolvedValue([order("o1"), order("o2")]);
});

describe("ROI calculation (MAR-39)", () => {
  it("AC1: revenue minus refunds minus discounts, against the cost", () => {
    // 200.00 before discount - 30.00 refunded - 20.00 discount = 150.00; cost 50.00 → +200 %
    expect(
      campaignRoi({
        grossMinor: 20000,
        refundsMinor: 3000,
        discountMinor: 2000,
        costMinor: 5000,
      }),
    ).toEqual({ netRevenueMinor: 15000, roiPercent: 200 });
  });

  it("AC1: is negative when the campaign cost more than it brought in", () => {
    expect(
      campaignRoi({
        grossMinor: 2000,
        refundsMinor: 0,
        discountMinor: 0,
        costMinor: 3000,
      }).roiPercent,
    ).toBe(-33.3);
  });

  it.each([null, 0])("AC1: has no ROI when the cost is %s", (costMinor) => {
    expect(
      campaignRoi({
        grossMinor: 2000,
        refundsMinor: 0,
        discountMinor: 0,
        costMinor,
      }).roiPercent,
    ).toBeNull();
  });

  it("AC1, AC2: takes the discount off once, from our own order totals", async () => {
    const [report] = await listCampaignReports();
    // Two orders of 100.00, each paid 90.00 after a 10.00 discount.
    expect(report).toMatchObject({
      revenue: 180,
      discountGiven: 20,
      refunds: 0,
      netRevenue: 180,
      cost: 50,
      roiPercent: 260,
      invoicedOrders: 0,
    });
  });

  it("AC3: uses Accounting's invoices and refunds where they exist", async () => {
    db.order.findMany.mockResolvedValue([
      order("o1", {
        invoice: { grossMinor: 9000 },
        payments: [{ refunds: [{ amountMinor: 2500 }, { amountMinor: 500 }] }],
      }),
      order("o2"),
    ]);
    const [report] = await listCampaignReports();
    expect(report).toMatchObject({
      orders: 2,
      invoicedOrders: 1,
      revenue: 180,
      refunds: 30,
      netRevenue: 150,
      roiPercent: 200,
    });
  });
});

describe("PUT /campaigns/{id}/cost (MAR-39)", () => {
  it("saves the cost in cents and answers with the report", async () => {
    const response = await put({ cost: 49.9 });
    expect(response.status).toBe(200);
    expect((await response.json()).data.campaignId).toBe("c1");
    expect(session.mock.calls[0][1]).toBe("promotions:write");
    expect(db.marketingCampaign.updateMany).toHaveBeenCalledWith({
      where: { campaignId: "c1" },
      data: { costMinor: 4990 },
    });
  });

  it("clears the cost with null", async () => {
    await put({ cost: null });
    expect(db.marketingCampaign.updateMany.mock.calls[0][0].data).toEqual({
      costMinor: null,
    });
  });

  it.each([-1, 1.999, 1_000_001, "50", undefined])(
    "rejects the cost %s",
    async (cost) => {
      expect((await put({ cost })).status).toBe(400);
      expect(db.marketingCampaign.updateMany).not.toHaveBeenCalled();
    },
  );

  it("answers 404 for an unknown campaign", async () => {
    db.marketingCampaign.updateMany.mockResolvedValue({ count: 0 });
    expect((await put({ cost: 5 })).status).toBe(404);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  campaignReportSchema,
  saveCampaignCost,
} from "../backoffice/campaigns/report-client";
import {
  accountingLabel,
  accountingUse,
  formatRoi,
  parseCost,
} from "../backoffice/campaigns/report-format";

const report = {
  campaignId: "c1",
  name: "Winter",
  status: "sent",
  sentAt: null,
  emailsSent: 1,
  opens: 0,
  clicks: 0,
  uniqueClicks: 0,
  orders: 3,
  revenue: 180,
  discountGiven: 20,
  refunds: 30,
  netRevenue: 150,
  cost: 50,
  roiPercent: 200,
  invoicedOrders: 1,
  currency: "EUR",
};

afterEach(() => vi.unstubAllGlobals());

describe("ROI on the report screens (MAR-43)", () => {
  it("AC1: shows the ROI with its sign, and a dash without a cost", () => {
    expect(formatRoi(200)).toBe("+200.0 %");
    expect(formatRoi(-33.3)).toBe("-33.3 %");
    expect(formatRoi(0)).toBe("0.0 %");
    expect(formatRoi(null)).toBe("—");
  });

  it("AC1: accepts a report with and without a cost", () => {
    expect(campaignReportSchema.safeParse(report).success).toBe(true);
    expect(
      campaignReportSchema.safeParse({
        ...report,
        cost: null,
        roiPercent: null,
      }).success,
    ).toBe(true);
  });

  it.each([
    [0, 0, "No orders", /^Accounting data not used: no order is credited/],
    [3, 0, "Not used", /^Accounting data not used: no credited order has/],
    [3, 1, "Used for 1 of 3", /^Accounting data partly used: 1 of 3/],
    [3, 3, "Used", /^Accounting data used/],
  ])(
    "AC2: %i orders, %i invoiced: says if Accounting data was used",
    (orders, invoicedOrders, short, long) => {
      expect(accountingUse({ orders, invoicedOrders })).toBe(short);
      expect(accountingLabel({ orders, invoicedOrders })).toMatch(long);
    },
  );

  it("reads the typed cost with a point or a comma", () => {
    expect(parseCost(" 49.90 ")).toBe(49.9);
    expect(parseCost("49,9")).toBe(49.9);
    expect(parseCost("")).toBeNull();
    for (const typed of ["-1", "1.999", "1.000,00", "abc", "1e3"])
      expect(parseCost(typed)).toBeUndefined();
  });

  it("saves the cost and reads the new report from the answer", async () => {
    const fetch = vi.fn(async () => Response.json({ data: report }));
    vi.stubGlobal("fetch", fetch);
    expect(await saveCampaignCost("c1", 50)).toMatchObject({
      ok: true,
      data: { roiPercent: 200 },
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/marketing/campaigns/c1/cost",
      expect.objectContaining({ method: "PUT", body: '{"cost":50}' }),
    );
  });
});

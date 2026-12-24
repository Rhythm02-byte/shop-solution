import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const reports = vi.hoisted(() => vi.fn());
vi.mock("../server/actions/list-campaign-reports", () => ({
  listCampaignReports: reports,
}));

import {
  barWidth,
  CHART_LIMIT,
  responseRows,
  revenueRows,
} from "../backoffice/campaigns/report-chart-data";
import type { CampaignReport } from "../backoffice/campaigns/report-client";
import { exportCampaignReportsHandler } from "../server/actions/export-campaign-reports";

const report = (extra: Partial<CampaignReport> = {}): CampaignReport => ({
  campaignId: "c1",
  name: "Winter",
  status: "sent",
  sentAt: "2026-12-01T09:00:00.000Z",
  emailsSent: 8,
  opens: 4,
  clicks: 9,
  uniqueClicks: 2,
  orders: 1,
  revenue: 25,
  discountGiven: 5,
  refunds: 5,
  netRevenue: 20,
  cost: 30,
  roiPercent: -33.3,
  invoicedOrders: 1,
  currency: "EUR",
  ...extra,
});
const request = new Request(
  "http://localhost/api/v1/marketing/campaigns/reports/export",
);

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ ok: true });
});

describe("report export (MAR-47)", () => {
  it("AC1: exports campaign and ROI numbers as CSV", async () => {
    reports.mockResolvedValue([report()]);
    const response = await exportCampaignReportsHandler(request);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain(
      "campaign-reports.csv",
    );
    expect((await response.text()).split("\r\n")).toEqual([
      '"campaignId","name","status","sentAt","emailsSent","opens","clicks","uniqueClicks","orders","invoicedOrders","revenue","discountGiven","refunds","netRevenue","cost","roiPercent","currency"',
      '"c1","Winter","sent","2026-12-01T09:00:00.000Z",8,4,9,2,1,1,25,5,5,20,30,-33.3,"EUR"',
    ]);
  });

  it("AC1: leaves a missing cost empty and never runs a name as a formula", async () => {
    reports.mockResolvedValue([
      report({ name: '=1+1 "Sale"', cost: null, roiPercent: null }),
    ]);
    const csv = await (await exportCampaignReportsHandler(request)).text();
    expect(csv).toContain('"\'=1+1 ""Sale"""');
    expect(csv).toMatch(/,20,,,"EUR"$/);
  });

  it("AC1: needs promotions:read", async () => {
    session.mockResolvedValue({ ok: false, status: 401 });
    expect((await exportCampaignReportsHandler(request)).status).toBe(401);
    expect(reports).not.toHaveBeenCalled();
  });
});

describe("report charts (MAR-47)", () => {
  it("AC2: compares net revenue with cost for sent campaigns only", () => {
    const rows = revenueRows([
      report(),
      report({ campaignId: "c2", status: "draft" }),
      report({ campaignId: "c3", cost: null, roiPercent: null }),
    ]);
    expect(rows.map((row) => row.key)).toEqual(["c1", "c3"]);
    expect(rows[0].bars.map((bar) => bar.label)).toEqual([
      "20.00 EUR",
      "30.00 EUR",
    ]);
    expect(rows[1].bars[1]).toMatchObject({
      value: 0,
      label: "No cost entered",
    });
  });

  it("AC2: draws at most the newest campaigns", () => {
    const many = Array.from({ length: CHART_LIMIT + 3 }, (_, n) =>
      report({ campaignId: `c${n}` }),
    );
    expect(revenueRows(many)).toHaveLength(CHART_LIMIT);
    expect(revenueRows(many)[0].key).toBe("c0");
  });

  it("AC2: scales every bar against the longest one", () => {
    const rows = revenueRows([report()]);
    expect(barWidth(30, rows)).toBe(100);
    expect(barWidth(15, rows)).toBe(50);
    expect(barWidth(0, [])).toBe(0);
  });

  it("AC2: shows one campaign's response as people, not repeat clicks", () => {
    expect(responseRows(report()).map((row) => row.bars[0].value)).toEqual([
      8, 4, 2,
    ]);
    expect(responseRows(report())[2].details).toEqual([
      "25.0 % of emails sent",
    ]);
    expect(responseRows(report({ emailsSent: 0 }))[0].details).toEqual([
      "No emails sent",
    ]);
  });
});

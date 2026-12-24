import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
vi.mock("@/server/db", async () => {
  const url = process.env.MARKETING_TEST_DATABASE_URL;
  if (!url) return { db: {} };
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1"].includes(host))
    throw new Error("Marketing tests require a disposable local database.");
  const { PrismaClient } = await import("@/generated/prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  return {
    db: new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) }),
  };
});

import { db } from "@/server/db";
import { getKpis } from "../server/actions/get-kpis";
import { listCampaignReports } from "../server/actions/list-campaign-reports";
import { seedReportData } from "./report-seed";

// MAR-51: the report's numbers against plain SQL on the order, payment, refund and invoice tables.
// The SQL is written separately on purpose: sharing code with the report would hide its mistakes.
const now = new Date();
let seed: Awaited<ReturnType<typeof seedReportData>>;

const RAW_ORDERS = `
  SELECT a."campaignId", o.id, o."placedAt", o."grandTotalMinor" AS paid, o."discountTotalMinor" AS discount,
         i."grossMinor" AS invoiced,
         (SELECT COALESCE(SUM(r."amountMinor"), 0)::int FROM refund r JOIN payment p ON p.id = r."paymentId"
           WHERE p."orderId" = o.id) AS refunded
    FROM marketing_attribution a
    JOIN shop_order o ON o.id = a."orderId"
    LEFT JOIN invoice i ON i."orderId" = o.id
   WHERE o.status <> 'CANCELLED' AND o.currency = 'EUR'
     AND (NOT EXISTS (SELECT 1 FROM payment p WHERE p."orderId" = o.id)
          OR EXISTS (SELECT 1 FROM payment p WHERE p."orderId" = o.id AND p.status IN ('PENDING', 'CONFIRMED')))`;

type RawOrder = {
  campaignId: string;
  id: string;
  placedAt: Date;
  paid: number;
  discount: number;
  invoiced: number | null;
  refunded: number;
};

const total = (values: number[]) => values.reduce((sum, v) => sum + v, 0);

describe.skipIf(!databaseUrl)(
  "report numbers against raw orders (MAR-51)",
  () => {
    let raw: RawOrder[];

    beforeAll(async () => {
      seed = await seedReportData(db, now);
      raw = await db.$queryRawUnsafe<RawOrder[]>(RAW_ORDERS);
    });

    afterAll(async () => {
      await seed?.remove();
      await db.$disconnect();
    });

    it("AC1: every campaign's orders, revenue, discounts, refunds and net revenue match", async () => {
      const reports = await listCampaignReports();
      expect(reports.length).toBeGreaterThanOrEqual(3);
      for (const report of reports) {
        const orders = raw.filter((o) => o.campaignId === report.campaignId);
        const paid = total(orders.map((o) => o.paid));
        const refunded = total(orders.map((o) => o.refunded));
        expect({
          name: report.name,
          orders: report.orders,
          invoicedOrders: report.invoicedOrders,
          revenue: Math.round(report.revenue * 100),
          discountGiven: Math.round(report.discountGiven * 100),
          refunds: Math.round(report.refunds * 100),
          netRevenue: Math.round(report.netRevenue * 100),
        }).toEqual({
          name: report.name,
          orders: orders.length,
          invoicedOrders: orders.filter((o) => o.invoiced !== null).length,
          revenue: paid,
          discountGiven: total(orders.map((o) => o.discount)),
          refunds: refunded,
          netRevenue: paid - refunded,
        });
      }
    });

    it("AC1: the seeded campaigns have the numbers worked out by hand", async () => {
      const [winter] = await listCampaignReports(seed.campaigns.winter.id);
      // 94.90 + 64.80 + 84.90 = 244.60 paid; 20.00 refunded; cost 50.00.
      expect(winter).toMatchObject({
        emailsSent: 4,
        opens: 2,
        clicks: 4,
        uniqueClicks: 2,
        orders: 3,
        invoicedOrders: 2,
        revenue: 244.6,
        discountGiven: 10,
        refunds: 20,
        netRevenue: 224.6,
        roiPercent: 349.2,
      });
      const [spring] = await listCampaignReports(seed.campaigns.spring.id);
      // 24.90 + 44.90 = 69.80; cost 120.00.
      expect(spring).toMatchObject({
        orders: 2,
        revenue: 69.8,
        netRevenue: 69.8,
        roiPercent: -41.8,
      });
    });

    it("AC1: Accounting's invoice totals equal the order totals", () => {
      for (const order of raw)
        if (order.invoiced !== null) expect(order.invoiced).toBe(order.paid);
    });

    it("AC1: the key numbers match", async () => {
      const kpis = await getKpis(now);
      const since = now.getTime() - 30 * 24 * 60 * 60 * 1000;
      expect(Math.round(kpis.campaignRevenueLast30Days * 100)).toBe(
        total(
          raw.filter((o) => o.placedAt.getTime() >= since).map((o) => o.paid),
        ),
      );
      const [{ redemptions, subscribers }] = await db.$queryRawUnsafe<
        { redemptions: number; subscribers: number }[]
      >(
        `SELECT (SELECT COUNT(*)::int FROM order_discount d JOIN shop_order o ON o.id = d."orderId"
                WHERE d."codeId" IS NOT NULL AND d."reversedAt" IS NULL AND o.status <> 'CANCELLED'
                  AND d."appliedAt" >= $1::timestamp - interval '7 days') AS redemptions,
              (SELECT COUNT(*)::int FROM newsletter_subscriber WHERE status = 'subscribed') AS subscribers`,
        now.toISOString(),
      );
      expect(kpis.redemptionsLast7Days).toBe(redemptions);
      expect(kpis.confirmedSubscribers).toBe(subscribers);
    });
  },
);

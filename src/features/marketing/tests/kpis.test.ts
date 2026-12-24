import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({
  discountCode: { findMany: vi.fn() },
  orderDiscount: { count: vi.fn() },
  newsletterSubscriber: { count: vi.fn() },
  marketingAttribution: { findMany: vi.fn() },
  order: { aggregate: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { kpisSchema } from "../backoffice/overview/overview-client";
import { getKpis, getKpisHandler } from "../server/actions/get-kpis";

const now = new Date("2026-12-24T12:00:00Z");
const request = new Request("http://localhost/api/v1/marketing/kpis");

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ ok: true });
  db.discountCode.findMany.mockResolvedValue([
    { maxUses: null, _count: { applications: 9 } },
    { maxUses: 2, _count: { applications: 1 } },
    { maxUses: 2, _count: { applications: 2 } },
  ]);
  db.orderDiscount.count.mockResolvedValue(3);
  db.newsletterSubscriber.count.mockResolvedValue(7);
  db.marketingAttribution.findMany.mockResolvedValue([{ orderId: "o1" }]);
  db.order.aggregate.mockResolvedValue({ _sum: { grandTotalMinor: 5990 } });
});

describe("GET /kpis (MAR-31)", () => {
  it("AC1: returns the four numbers and leaves out a used-up code", async () => {
    expect(await getKpis(now)).toEqual({
      activeCodes: 2,
      redemptionsLast7Days: 3,
      confirmedSubscribers: 7,
      campaignRevenueLast30Days: 59.9,
      currency: "EUR",
      generatedAt: now.toISOString(),
    });
  });

  it("AC1: uses 7 days for redemptions and 30 days for revenue, without cancelled orders", async () => {
    await getKpis(now);
    expect(db.orderDiscount.count.mock.calls[0][0].where).toMatchObject({
      reversedAt: null,
      appliedAt: { gte: new Date("2026-12-17T12:00:00Z"), lte: now },
      order: { status: { not: "CANCELLED" } },
    });
    expect(db.order.aggregate.mock.calls[0][0].where).toMatchObject({
      id: { in: ["o1"] },
      status: { not: "CANCELLED" },
      placedAt: { gte: new Date("2026-11-24T12:00:00Z"), lte: now },
    });
  });

  it("AC1: shows 0 when no order was credited", async () => {
    db.order.aggregate.mockResolvedValue({ _sum: { grandTotalMinor: null } });
    expect((await getKpis(now)).campaignRevenueLast30Days).toBe(0);
  });

  it("AC2: needs promotions:read", async () => {
    session.mockResolvedValue({ ok: false, status: 403 });
    expect((await getKpisHandler(request)).status).toBe(403);
    expect(session.mock.calls[0][1]).toBe("promotions:read");
    expect(db.discountCode.findMany).not.toHaveBeenCalled();
  });

  it("AC3: the overview page accepts the response as it is", async () => {
    const body = await (await getKpisHandler(request)).json();
    expect(kpisSchema.safeParse(body.data).success).toBe(true);
  });
});

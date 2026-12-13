import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({
  order: { findUnique: vi.fn() },
  orderDiscount: { findFirst: vi.fn() },
  marketingCampaign: { findUnique: vi.fn() },
  marketingCampaignClick: { findUnique: vi.fn(), create: vi.fn() },
  marketingAttribution: { upsert: vi.fn() },
  newsletterSubscriber: { findUnique: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { attributeOrder } from "../server/actions/attribute-order";
import { receiveOrderEventHandler } from "../server/actions/receive-order-event";
import { campaignClickHandler } from "../server/actions/record-campaign-click";

const now = new Date("2026-12-13T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86400000);
const post = (body: unknown) =>
  new Request("http://localhost/api/v1/marketing/events", {
    method: "POST",
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  db.order.findUnique.mockResolvedValue({ placedAt: now });
  db.marketingCampaignClick.findUnique.mockResolvedValue({
    campaignId: "linked",
    createdAt: daysAgo(2),
  });
});

describe("attribution", () => {
  it("credits a campaign's discount code before a clicked link", async () => {
    db.orderDiscount.findFirst.mockResolvedValue({
      promotion: { campaignId: "coded" },
    });
    expect(await attributeOrder("o1", "mkt_1", now)).toEqual({
      campaignId: "coded",
      source: "code",
    });
  });

  it("credits a link for 7 days, not longer", async () => {
    expect(await attributeOrder("o1", "mkt_1", now)).toEqual({
      campaignId: "linked",
      source: "link",
    });
    db.marketingCampaignClick.findUnique.mockResolvedValue({
      campaignId: "linked",
      createdAt: daysAgo(8),
    });
    expect(await attributeOrder("o1", "mkt_1", now)).toBeNull();
  });

  it("ignores unknown and old orders", async () => {
    db.order.findUnique.mockResolvedValue({ placedAt: daysAgo(2) });
    expect(await attributeOrder("o1", "mkt_1", now)).toBeNull();
    db.order.findUnique.mockResolvedValue(null);
    expect(await attributeOrder("o1", "mkt_1", now)).toBeNull();
    expect(db.marketingAttribution.upsert).not.toHaveBeenCalled();
  });

  it("answers checkout's event with 202 and a bad one with 400", async () => {
    const event = {
      specversion: "1.0",
      type: "order.placed",
      source: "/storefront",
      id: "evt-1",
      data: { orderId: "o1" },
    };
    const response = await receiveOrderEventHandler(post(event));
    expect(response.status).toBe(202);
    expect((await response.json()).data).toEqual({ id: "evt-1" });
    expect((await receiveOrderEventHandler(post({}))).status).toBe(400);
  });

  it("redirects a campaign link to the shop with a token, never elsewhere", async () => {
    db.marketingCampaign.findUnique.mockResolvedValue({ campaignId: "c1" });
    const response = await campaignClickHandler(
      new Request("http://localhost/m/c/c1?to=https://evil.example"),
      { params: Promise.resolve({ campaignId: "c1" }) },
    );
    const target = new URL(response.headers.get("location")!);
    expect(response.status).toBe(302);
    expect(target.host).toBe("localhost:3000");
    expect(target.searchParams.get("mkt")).toMatch(/^mkt_/);
  });
});

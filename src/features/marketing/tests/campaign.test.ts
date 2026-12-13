import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
const db = vi.hoisted(() => ({
  marketingCampaign: {
    updateMany: vi.fn(),
    findMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  newsletterSubscriber: { findMany: vi.fn() },
  marketingOutboxEmail: { createMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/server/db", () => ({ db }));

import { campaignScheduleSchema } from "../schemas/campaign.schema";
import { draftCampaignEmail } from "../server/actions/draft-campaign-email";
import { sendCampaign } from "../server/actions/send-campaign";
import { sendDueCampaigns } from "../server/actions/send-due-campaigns";

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  db.$transaction.mockImplementation((work) => work(db));
  db.marketingCampaign.updateMany.mockResolvedValue({ count: 1 });
  db.marketingCampaign.findUniqueOrThrow.mockResolvedValue({
    campaignId: "c1",
    subject: "Sale",
    body: "Hello",
  });
  db.newsletterSubscriber.findMany.mockResolvedValue([
    { id: "s1", email: "ana@shop.test", token: "t1" },
  ]);
});

describe("campaigns", () => {
  it("sends only to subscribed people, each with an unsubscribe link", async () => {
    expect(await sendCampaign("c1")).toMatchObject({ recipientCount: 1 });
    expect(db.newsletterSubscriber.findMany.mock.calls[0][0].where).toEqual({
      status: "subscribed",
    });
    const [email] = db.marketingOutboxEmail.createMany.mock.calls[0][0].data;
    expect(email.body).toContain("unsubscribe?token=t1");
    expect(email.campaignId).toBe("c1");
    expect(email.body).toContain("/m/c/c1?s=s1");
  });

  it("does not send a campaign twice", async () => {
    db.marketingCampaign.updateMany.mockResolvedValue({ count: 0 });
    expect(await sendCampaign("c1")).toBeNull();
    expect(db.marketingOutboxEmail.createMany).not.toHaveBeenCalled();
  });

  it("sends only scheduled campaigns that are due", async () => {
    db.marketingCampaign.findMany.mockResolvedValue([{ campaignId: "c1" }]);
    const now = new Date("2026-12-13T12:00:00Z");
    expect(await sendDueCampaigns(now)).toHaveLength(1);
    expect(db.marketingCampaign.updateMany.mock.calls[0][0].where).toEqual({
      campaignId: "c1",
      status: "scheduled",
      scheduledAt: { lte: now },
    });
  });

  it("refuses a schedule in the past", () => {
    expect(
      campaignScheduleSchema.safeParse({ scheduledAt: "2020-01-01T00:00:00Z" })
        .success,
    ).toBe(false);
  });

  it("gives no AI draft, and calls nobody, without a configured model", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(await draftCampaignEmail("Winter sale")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

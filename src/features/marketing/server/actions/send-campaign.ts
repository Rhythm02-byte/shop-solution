import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { campaignIdSchema } from "../../schemas/campaign.schema";
import { buildCampaignEmail } from "../../utils/campaign-email";
import { ok } from "../../utils/http";
import { notDraft, type IdContext } from "./campaign-responses";
import { appBaseUrl } from "../app-base-url";

/**
 * Stores one outbox email per subscribed person. The status change comes first and only matches a
 * campaign that was not sent, so two calls at once cannot send it twice. Returns null if it did not match.
 */
export function sendCampaign(
  id: string,
  from: Prisma.MarketingCampaignWhereInput = { status: "draft" },
) {
  return db.$transaction(async (tx) => {
    const { count } = await tx.marketingCampaign.updateMany({
      where: { ...from, campaignId: id },
      data: { status: "sent", sentAt: new Date() },
    });
    if (!count) return null;
    const campaign = await tx.marketingCampaign.findUniqueOrThrow({
      where: { campaignId: id },
    });
    const subscribers = await tx.newsletterSubscriber.findMany({
      where: { status: "subscribed" },
      select: { id: true, email: true, token: true },
    });
    const base = appBaseUrl();
    await tx.marketingOutboxEmail.createMany({
      data: subscribers.map((subscriber) => ({
        kind: "campaign" as const,
        to: subscriber.email,
        ...buildCampaignEmail(campaign, base, subscriber),
        campaignId: id,
        subscriberId: subscriber.id,
      })),
    });
    return {
      campaignId: id,
      status: "sent" as const,
      recipientCount: subscribers.length,
    };
  });
}

// POST /campaigns/{id}/send
export async function sendCampaignHandler(
  request: Request,
  context: IdContext,
) {
  const { asManager } = await import("./api-handlers");
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const sent = id.success && (await sendCampaign(id.data));
    return sent ? ok(sent) : notDraft();
  });
}

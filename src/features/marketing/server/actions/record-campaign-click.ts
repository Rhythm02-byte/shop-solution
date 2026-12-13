import "server-only";

import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { campaignIdSchema } from "../../schemas/campaign.schema";
import { appBaseUrl } from "./subscribe-newsletter";

/** Null when there is no such campaign. */
export async function recordCampaignClick(
  campaignId: string,
  subscriberId: string | null,
) {
  const campaign = await db.marketingCampaign.findUnique({
    where: { campaignId },
    select: { campaignId: true },
  });
  if (!campaign) return null;
  const subscriber = subscriberId
    ? await db.newsletterSubscriber.findUnique({
        where: { id: subscriberId },
        select: { id: true },
      })
    : null;
  const token = `mkt_${randomUUID()}`;
  await db.marketingCampaignClick.create({
    data: { token, campaignId, subscriberId: subscriber?.id },
  });
  return token;
}

// GET /m/c/{campaignId}?s=: the link in campaign emails. It only ever redirects to the shop itself.
export async function campaignClickHandler(
  request: Request,
  context: { params: Promise<{ campaignId: string }> },
) {
  const destination = new URL("/", appBaseUrl());
  const id = campaignIdSchema.safeParse((await context.params).campaignId);
  const token =
    id.success &&
    (await recordCampaignClick(
      id.data,
      new URL(request.url).searchParams.get("s"),
    ));
  // The shop's AttributionTracker reads `mkt` and keeps it for 7 days.
  if (token) destination.searchParams.set("mkt", token);
  return new Response(null, {
    status: 302,
    headers: { Location: destination.toString(), "Cache-Control": "no-store" },
  });
}

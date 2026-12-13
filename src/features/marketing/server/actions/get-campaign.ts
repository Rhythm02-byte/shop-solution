import "server-only";

import { db } from "@/server/db";
import { campaignIdSchema } from "../../schemas/campaign.schema";
import { toCampaignDto } from "../../utils/campaign-dto";
import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";
import { notFound, type IdContext } from "./campaign-responses";
import { countRecipients } from "./list-campaigns";

export async function getCampaign(id: string) {
  const record = await db.marketingCampaign.findUnique({
    where: { campaignId: id },
    include: { campaign: true },
  });
  if (!record) return null;
  return { ...toCampaignDto(record), recipientCount: await countRecipients() };
}

// GET /campaigns/{id}
export function getCampaignHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:read", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const campaign = id.success && (await getCampaign(id.data));
    return campaign ? ok(campaign) : notFound();
  });
}

import "server-only";

import { db } from "@/server/db";
import {
  campaignIdSchema,
  campaignInputSchema,
  type CampaignInput,
} from "../../schemas/campaign.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";
import { notEditable, type IdContext } from "./campaign-responses";
import { getCampaign } from "./get-campaign";

/** Only drafts change: a scheduled or sent email stays as it was approved. */
export async function updateCampaign(
  id: string,
  { name, subject, body }: CampaignInput,
) {
  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.marketingCampaign.updateMany({
      where: { campaignId: id, status: "draft" },
      data: { subject, body },
    });
    if (count) await tx.campaign.update({ where: { id }, data: { name } });
    return count > 0;
  });
  return changed ? getCampaign(id) : null;
}

// PATCH /campaigns/{id}
export function updateCampaignHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const input = campaignInputSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const campaign = id.success && (await updateCampaign(id.data, input.data));
    return campaign ? ok(campaign) : notEditable();
  });
}

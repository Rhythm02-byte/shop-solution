import "server-only";

import { db } from "@/server/db";
import {
  campaignInputSchema,
  type CampaignInput,
} from "../../schemas/campaign.schema";
import { toCampaignDto } from "../../utils/campaign-dto";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";

export async function createCampaign({ name, subject, body }: CampaignInput) {
  const record = await db.marketingCampaign.create({
    data: {
      subject,
      body,
      campaign: { create: { name, startsAt: new Date() } },
    },
    include: { campaign: true },
  });
  return toCampaignDto(record);
}

// POST /campaigns
export function createCampaignHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = campaignInputSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    return ok(await createCampaign(input.data), 201);
  });
}

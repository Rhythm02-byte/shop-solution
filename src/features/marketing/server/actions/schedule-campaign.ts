import "server-only";

import { db } from "@/server/db";
import {
  campaignIdSchema,
  campaignScheduleSchema,
} from "../../schemas/campaign.schema";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";
import { notDraft, type IdContext } from "./campaign-responses";

export async function scheduleCampaign(id: string, scheduledAt: Date) {
  const { count } = await db.marketingCampaign.updateMany({
    where: { campaignId: id, status: "draft" },
    data: { status: "scheduled", scheduledAt },
  });
  return count > 0;
}

export async function cancelSchedule(id: string) {
  const { count } = await db.marketingCampaign.updateMany({
    where: { campaignId: id, status: "scheduled" },
    data: { status: "draft", scheduledAt: null },
  });
  return count > 0;
}

// POST /campaigns/{id}/schedule
export function scheduleCampaignHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const input = campaignScheduleSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const done =
      id.success &&
      (await scheduleCampaign(id.data, new Date(input.data.scheduledAt)));
    return done ? ok({ id: id.data, status: "scheduled" }) : notDraft();
  });
}

// DELETE /campaigns/{id}/schedule
export function cancelScheduleHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    return id.success && (await cancelSchedule(id.data))
      ? ok({ id: id.data, status: "draft" })
      : fail(409, "campaign_not_scheduled", "The campaign is not scheduled.");
  });
}

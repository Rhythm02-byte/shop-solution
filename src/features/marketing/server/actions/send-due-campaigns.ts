import "server-only";

import { db } from "@/server/db";
import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";
import { sendCampaign } from "./send-campaign";

/** The shop has no scheduler yet, so due campaigns go out when someone asks for it. */
export async function sendDueCampaigns(now = new Date()) {
  const where = { status: "scheduled", scheduledAt: { lte: now } } as const;
  const due = await db.marketingCampaign.findMany({
    where,
    select: { campaignId: true },
  });
  const sent = [];
  for (const { campaignId } of due) {
    const result = await sendCampaign(campaignId, where);
    if (result) sent.push(result);
  }
  return sent;
}

// POST /campaigns/send-due
export function sendDueCampaignsHandler(request: Request) {
  return asManager(request, "promotions:write", async () =>
    ok(await sendDueCampaigns()),
  );
}

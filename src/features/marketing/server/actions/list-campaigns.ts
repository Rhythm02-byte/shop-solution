import "server-only";

import { db } from "@/server/db";
import { toCampaignDto } from "../../utils/campaign-dto";
import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";

export async function listCampaigns() {
  const records = await db.marketingCampaign.findMany({
    include: { campaign: true },
    orderBy: { createdAt: "desc" },
  });
  return records.map(toCampaignDto);
}

/** How many people a send would reach now. */
export function countRecipients() {
  return db.newsletterSubscriber.count({ where: { status: "subscribed" } });
}

// GET /campaigns
export function listCampaignsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    ok(await listCampaigns()),
  );
}

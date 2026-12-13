import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { toCampaignDto } from "../../utils/campaign-dto";
import { invalidInput, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

const filterSchema = z.object({
  status: z.enum(["draft", "scheduled", "sent"]).optional(),
});

/** Newest first, each with the number of emails it sent. */
export async function listCampaigns(
  status?: z.output<typeof filterSchema>["status"],
) {
  const records = await db.marketingCampaign.findMany({
    where: { status },
    include: { campaign: true },
    orderBy: { createdAt: "desc" },
  });
  const counts = await db.marketingOutboxEmail.groupBy({
    by: ["campaignId"],
    where: { campaignId: { in: records.map((r) => r.campaignId) } },
    _count: { _all: true },
  });
  return records.map((record) => ({
    ...toCampaignDto(record),
    recipientCount:
      counts.find((c) => c.campaignId === record.campaignId)?._count._all ?? 0,
  }));
}

/** How many people a send would reach now. */
export function countRecipients() {
  return db.newsletterSubscriber.count({ where: { status: "subscribed" } });
}

// GET /campaigns?status=
export function listCampaignsHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = filterSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return invalidInput(input.error);
    return ok(await listCampaigns(input.data.status));
  });
}

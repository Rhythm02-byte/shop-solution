import "server-only";

import { timingSafeEqual } from "node:crypto";
import { db } from "@/server/db";
import { fail, ok } from "../../utils/http";
import { sendCampaign } from "./send-campaign";

/** Scheduled campaigns are claimed by the same transaction as a manual send. */
export async function sendDueCampaigns(now = new Date()) {
  const where = { status: "scheduled", scheduledAt: { lte: now } } as const;
  const due = await db.marketingCampaign.findMany({
    where,
    select: { campaignId: true },
    orderBy: [{ scheduledAt: "asc" }, { campaignId: "asc" }],
  });
  const sent = [];
  for (const { campaignId } of due) {
    try {
      const result = await sendCampaign(campaignId, where);
      if (result) sent.push(result);
    } catch (error) {
      // The failed transaction rolls back; a later run can retry it.
      console.error(
        "[marketing] Scheduled campaign failed",
        campaignId,
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  }
  return sent;
}

// POST /campaigns/send-due
export async function sendDueCampaignsHandler(request: Request) {
  const { asManager } = await import("./api-handlers");
  return asManager(request, "promotions:write", async () =>
    ok(await sendDueCampaigns()),
  );
}

/** Scheduler-only HTTP trigger for deployments with an external cron. */
export async function scheduledCampaignsHandler(request: Request) {
  const secret = process.env.MARKETING_SCHEDULER_TOKEN;
  if (!secret) return fail(404, "not_found", "Not found.");
  const expected = Buffer.from("Bearer " + secret);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return fail(401, "unauthorized", "A valid scheduler token is required.");
  return ok(await sendDueCampaigns());
}

import "server-only";

import { db } from "@/server/db";
import {
  campaignCostSchema,
  campaignIdSchema,
} from "../../schemas/campaign.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { toMinor } from "../../utils/money";
import { asManager } from "./api-handlers";
import { notFound, type IdContext } from "./campaign-responses";
import { listCampaignReports } from "./list-campaign-reports";

/** Allowed in every status: the final cost is often known only after sending. */
export async function setCampaignCost(id: string, cost: number | null) {
  const { count } = await db.marketingCampaign.updateMany({
    where: { campaignId: id },
    data: { costMinor: cost === null ? null : toMinor(cost) },
  });
  return count > 0;
}

// PUT /campaigns/{id}/cost (answers with the campaign's new report)
export function setCampaignCostHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const input = campaignCostSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    if (!id.success || !(await setCampaignCost(id.data, input.data.cost)))
      return notFound();
    const [report] = await listCampaignReports(id.data);
    return report ? ok(report) : notFound();
  });
}

import "server-only";

import { campaignIdSchema } from "../../schemas/campaign.schema";
import { fail, ok } from "../../utils/http";
import { asManager } from "./api-handlers";
import type { IdContext } from "./campaign-responses";
import { listCampaignReports } from "./list-campaign-reports";

// GET /campaigns/{id}/report
export function getCampaignReportHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:read", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const [report] = id.success ? await listCampaignReports(id.data) : [];
    return report ? ok(report) : fail(404, "not_found", "Campaign not found.");
  });
}

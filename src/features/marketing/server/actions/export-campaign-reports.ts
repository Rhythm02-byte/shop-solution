import "server-only";

import { csvResponse, toCsv } from "../../utils/csv";
import { asManager } from "./api-handlers";
import { listCampaignReports } from "./list-campaign-reports";

type Report = Awaited<ReturnType<typeof listCampaignReports>>[number];

// The columns are the field names of CampaignReport, so the file reads like the API.
const COLUMNS = [
  "campaignId",
  "name",
  "status",
  "sentAt",
  "emailsSent",
  "opens",
  "clicks",
  "uniqueClicks",
  "orders",
  "invoicedOrders",
  "revenue",
  "discountGiven",
  "refunds",
  "netRevenue",
  "cost",
  "roiPercent",
  "currency",
] as const satisfies readonly (keyof Report)[];

export function campaignReportsToCsv(reports: Report[]) {
  return toCsv([
    [...COLUMNS],
    ...reports.map((report) => COLUMNS.map((column) => report[column])),
  ]);
}

// GET /campaigns/reports/export
export function exportCampaignReportsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    csvResponse(
      campaignReportsToCsv(await listCampaignReports()),
      "campaign-reports.csv",
    ),
  );
}

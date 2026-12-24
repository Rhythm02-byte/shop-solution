import { z } from "zod";
import { campaignApi, campaignStatuses } from "./campaign-client";

// Browser-side calls for the report screens (MAR-28). They read MAR-23's API as it is
// (contracts/marketing.yaml, CampaignReport) and never recompute a number, so the screens
// always show exactly what the API answers.

export const campaignReportSchema = z.object({
  campaignId: z.string().min(1),
  name: z.string(),
  status: z.enum(campaignStatuses),
  sentAt: z.string().nullable(),
  emailsSent: z.number().int(),
  opens: z.number().int(),
  clicks: z.number().int(),
  uniqueClicks: z.number().int(),
  orders: z.number().int(),
  revenue: z.number(),
  discountGiven: z.number(),
  refunds: z.number(),
  netRevenue: z.number(),
  cost: z.number().nullable(),
  roiPercent: z.number().nullable(),
  invoicedOrders: z.number().int(),
  currency: z.literal("EUR"),
});

export type CampaignReport = z.infer<typeof campaignReportSchema>;

export function fetchCampaignReports() {
  return campaignApi("/campaigns/reports", z.array(campaignReportSchema));
}

export function fetchCampaignReport(campaignId: string) {
  return campaignApi(
    `/campaigns/${encodeURIComponent(campaignId)}/report`,
    campaignReportSchema,
  );
}

/** MAR-43: null removes the cost. Answers with the campaign's new report. */
export function saveCampaignCost(campaignId: string, cost: number | null) {
  return campaignApi(
    `/campaigns/${encodeURIComponent(campaignId)}/cost`,
    campaignReportSchema,
    { method: "PUT", body: JSON.stringify({ cost }) },
  );
}

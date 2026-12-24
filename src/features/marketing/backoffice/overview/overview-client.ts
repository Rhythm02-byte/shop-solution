import { z } from "zod";
import { campaignApi } from "../campaigns/campaign-client";

export const kpisSchema = z.object({
  activeCodes: z.number().int(),
  redemptionsLast7Days: z.number().int(),
  confirmedSubscribers: z.number().int(),
  campaignRevenueLast30Days: z.number(),
  currency: z.literal("EUR"),
  generatedAt: z.string(),
});

export type Kpis = z.infer<typeof kpisSchema>;

export function fetchKpis() {
  return campaignApi("/kpis", kpisSchema);
}

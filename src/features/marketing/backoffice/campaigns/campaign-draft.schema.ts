import { z } from "zod";

export const CAMPAIGN_BRIEF_MAX_LENGTH = 1000;

export const campaignDraftBriefSchema = z.strictObject({
  brief: z.string().trim().min(1).max(CAMPAIGN_BRIEF_MAX_LENGTH),
});

export const campaignDraftSuggestionSchema = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .refine((value) => !/[\r\n]/.test(value), "Subject must be one line."),
  body: z.string().trim().min(1).max(5000),
});

export type CampaignDraftSuggestion = z.infer<
  typeof campaignDraftSuggestionSchema
>;

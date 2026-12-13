import { z } from "zod";

export const campaignInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1),
  segmentId: z.string().nullable().optional(),
});

export type CampaignInputDto = z.infer<typeof campaignInputSchema>;

export const campaignScheduleSchema = z.object({
  scheduledAt: z.iso.datetime({ offset: true }),
});

import { z } from "zod";

const text = (max: number) =>
  z
    .string({ error: "Enter a text." })
    .trim()
    .min(1, "Enter a text.")
    .max(max, `Use at most ${max} characters.`);

export const campaignInputSchema = z
  .object({ name: text(200), subject: text(300), body: text(5000) })
  .strict();

export const campaignScheduleSchema = z
  .object({
    scheduledAt: z.iso
      .datetime({ offset: true, error: "Enter a date and time." })
      .refine((v) => new Date(v) > new Date(), "Choose a future time."),
  })
  .strict();

export const campaignIdSchema = z.string().trim().min(1).max(64);

export const campaignDraftSchema = z.object({ brief: text(2000) }).strict();

export type CampaignInput = z.output<typeof campaignInputSchema>;

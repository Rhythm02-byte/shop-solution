import { z } from "zod";
import { money } from "../utils/money";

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

/** Body of PUT /campaigns/{id}/cost, in EUR. null removes the cost. */
export const campaignCostSchema = z
  .object({
    cost: z
      .number({ error: "Enter an amount." })
      .min(0, "Enter 0 or more.")
      .max(1_000_000, "Enter at most 1000000.")
      .refine(
        (value) => money(value).decimalPlaces() <= 2,
        "Use at most 2 decimal places, for example 5.99.",
      )
      .nullable(),
  })
  .strict();

export const campaignIdSchema = z.string().trim().min(1).max(64);

export const campaignDraftSchema = z.object({ brief: text(2000) }).strict();

export type CampaignInput = z.output<typeof campaignInputSchema>;

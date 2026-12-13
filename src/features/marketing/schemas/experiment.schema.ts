import { z } from "zod";

// Mirrors the experiment schemas in src/features/marketing/api/openapi.yaml.

const text = (max: number) =>
  z
    .string({ error: "Enter a text." })
    .trim()
    .min(1, "Enter a text.")
    .max(max, `Use at most ${max} characters.`);

export const experimentCreateSchema = z
  .object({
    name: text(100),
    variantA: text(300),
    variantB: text(300),
    percentA: z
      .number({ error: "Enter a whole number." })
      .int("Enter a whole number.")
      .min(1, "Enter 1 to 99.")
      .max(99, "Enter 1 to 99.")
      .default(50),
  })
  .strict();

export const experimentIdSchema = z.string().trim().min(1).max(64);

/** A random ID the page creates for a browser. It carries no personal data. */
export const visitorSchema = z
  .object({
    visitorId: z
      .string({ error: "Send a visitorId." })
      .regex(/^[A-Za-z0-9-]{8,64}$/, "Use 8 to 64 letters, digits or -."),
  })
  .strict();

export type CreateExperimentInput = z.output<typeof experimentCreateSchema>;

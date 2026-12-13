import { z } from "zod";
import { money } from "../utils/money";
import { normalizeCode } from "../utils/normalize-code";
import { scopeIdsSchema } from "./promotion.schema";

// Mirrors DiscountCodeCreate in src/features/marketing/api/openapi.yaml.
// free_shipping is left out: checkout does not apply a shipping discount yet.

const amount = z
  .number({ error: "Enter a number, for example 10." })
  .min(0, "Enter 0 or more.")
  .max(99999999.99, "Enter a smaller amount.")
  .refine(
    (value) => money(value).decimalPlaces() <= 2,
    "Use at most 2 decimal places, for example 5.99.",
  );
const uses = z
  .number({ error: "Enter a whole number." })
  .int("Enter a whole number.")
  .positive("Enter 1 or more.")
  .max(2147483647, "Enter a smaller number.");
const dateTime = z.iso.datetime({
  offset: true,
  error: "Enter a date and time with a time zone.",
});

export const discountCodeCreateSchema = z
  .object({
    currency: z.literal("EUR", { error: "Only EUR is supported." }).optional(),
    code: z
      .string({ error: "Enter a code." })
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,32}$/, "Use 3 to 32 letters, digits, - or _.")
      .transform(normalizeCode),
    type: z.enum(["percent", "fixed"], { error: "Must be percent or fixed." }),
    value: amount,
    validFrom: dateTime.default(() => new Date().toISOString()),
    validTo: dateTime.optional(),
    maxUses: uses.optional(),
    maxUsesPerCustomer: uses.optional(),
    minOrderTotal: amount.optional(),
    productIds: scopeIdsSchema.optional(),
    categoryIds: scopeIdsSchema.optional(),
    campaignId: z.string().trim().min(1).max(64).optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (input.type === "percent" && (input.value <= 0 || input.value > 100))
      issue("value", "Enter a percentage above 0 and at most 100.");
    if (input.type === "fixed" && input.value <= 0)
      issue("value", "Enter an amount above 0.");
    if (input.validTo && new Date(input.validTo) <= new Date(input.validFrom))
      issue("validTo", "The end must be after the start.");
    if (
      input.maxUses !== undefined &&
      input.maxUsesPerCustomer !== undefined &&
      input.maxUsesPerCustomer > input.maxUses
    )
      issue("maxUsesPerCustomer", "Must not be more than the total uses.");
  });

export const discountCodeFilterSchema = z
  .object({
    active: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export const discountCodeIdSchema = z.string().trim().min(1).max(64);

export type CreateDiscountCodeInput = z.output<typeof discountCodeCreateSchema>;
export type DiscountCodeFilter = z.output<typeof discountCodeFilterSchema>;

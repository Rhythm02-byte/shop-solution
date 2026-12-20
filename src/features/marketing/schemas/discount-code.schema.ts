import { z } from "zod";
import { money } from "../utils/money";
import { normalizeCode } from "../utils/normalize-code";
import { scopeIdsSchema } from "./promotion.schema";

// Mirrors DiscountCodeCreate in src/features/marketing/api/openapi.yaml.

const amount = z
  .number({ error: "Enter a number, for example 10." })
  .min(0, "Enter 0 or more.")
  .max(21474836.47, "Enter a smaller amount.")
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

const codeFields = z
  .object({
    currency: z.literal("EUR", { error: "Only EUR is supported." }).optional(),
    code: z
      .string({ error: "Enter a code." })
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,32}$/, "Use 3 to 32 letters, digits, - or _.")
      .transform(normalizeCode),
    type: z.enum(["percent", "fixed", "free_shipping"]),
    value: amount.optional(),
    validFrom: dateTime,
    validTo: dateTime.optional(),
    maxUses: uses.optional(),
    maxUsesPerCustomer: uses.optional(),
    minOrderTotal: amount.optional(),
    productIds: scopeIdsSchema.optional(),
    categoryIds: scopeIdsSchema.optional(),
    campaignId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const discountCodeCreateSchema = codeFields
  .extend({ validFrom: dateTime.default(() => new Date().toISOString()) })
  .superRefine((input, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (
      input.type === "percent" &&
      (input.value === undefined || input.value <= 0 || input.value > 100)
    )
      issue("value", "Enter a percentage above 0 and at most 100.");
    if (
      input.type === "fixed" &&
      (input.value === undefined || input.value <= 0)
    )
      issue("value", "Enter an amount above 0.");
    if (input.type === "free_shipping" && (input.value ?? 0) !== 0)
      issue("value", "Free shipping value must be 0.");
    if (input.validTo && new Date(input.validTo) <= new Date(input.validFrom))
      issue("validTo", "The end must be after the start.");
    if (
      input.maxUses !== undefined &&
      input.maxUsesPerCustomer !== undefined &&
      input.maxUsesPerCustomer > input.maxUses
    )
      issue("maxUsesPerCustomer", "Must not be more than the total uses.");
  })
  .transform((input) => ({ ...input, value: input.value ?? 0 }));

export const discountCodeUpdateSchema = codeFields
  .extend({
    validTo: dateTime.nullable(),
    maxUses: uses.nullable(),
    maxUsesPerCustomer: uses.nullable(),
    minOrderTotal: amount.nullable(),
    campaignId: codeFields.shape.campaignId.nullable(),
  })
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "At least one field is required.",
  );

export type UpdateDiscountCodeInput = z.output<typeof discountCodeUpdateSchema>;

export const discountCodeFilterSchema = z
  .object({
    active: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    campaignId: z.string().trim().min(1).max(64).optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export const discountCodeIdSchema = z.string().trim().min(1).max(64);

export type CreateDiscountCodeInput = z.output<typeof discountCodeCreateSchema>;
export type DiscountCodeFilter = z.output<typeof discountCodeFilterSchema>;

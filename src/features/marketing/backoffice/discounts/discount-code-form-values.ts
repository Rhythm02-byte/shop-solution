import Decimal from "decimal.js";
import type {
  CreateCodeBody,
  DiscountCode,
  UpdateCodeBody,
} from "./discount-code-client";
import { texts } from "./discount-code-texts";

// Form rules from docs/ui-spec.md 6.1 and the mapping of S2 to POST /discounts/codes.

export type CodeFormValues = {
  code: string;
  type: DiscountCode["type"];
  value: string;
  currency: string;
  validFrom: string;
  validTo: string;
  maxUses: string;
  maxUsesPerCustomer: string;
  minOrderTotal: string;
  /** MAR-21: comma-separated IDs; both empty = whole cart. */
  productIds: string;
  categoryIds: string;
  campaignId: string;
};

export type FieldName = keyof CodeFormValues;
export type FieldErrors = Partial<Record<FieldName, string>>;

/** Order of the fields on screen; the first one with an error gets the focus. */
export const fieldOrder: FieldName[] = [
  "code",
  "type",
  "value",
  "currency",
  "validFrom",
  "validTo",
  "maxUses",
  "maxUsesPerCustomer",
  "minOrderTotal",
  "productIds",
  "categoryIds",
  "campaignId",
];

export const initialValues: CodeFormValues = {
  code: "",
  type: "percent",
  value: "",
  currency: "EUR",
  validFrom: "",
  validTo: "",
  maxUses: "",
  maxUsesPerCustomer: "",
  minOrderTotal: "",
  productIds: "",
  categoryIds: "",
  campaignId: "",
};

const MAX_SCOPE_IDS = 100;

/** "p-1, p-2,,p-1" → ["p-1", "p-2"]: trimmed, empty parts dropped, duplicates removed. */
export function parseIdList(text: string): string[] {
  return [
    ...new Set(
      text
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ];
}

const CODE = /^[A-Za-z0-9_-]{3,32}$/;
const AMOUNT = /^\d+([.,]\d{1,2})?$/;
const WHOLE = /^\d+$/;
const MAX_INT = 2147483647;

function decimal(text: string) {
  return new Decimal(text.trim().replace(",", "."));
}

function wholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!WHOLE.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= MAX_INT ? value : null;
}

export function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function validateCodeForm(
  values: CodeFormValues,
  today: string,
): FieldErrors {
  const errors: FieldErrors = {};

  const code = values.code.trim();
  if (code === "") errors.code = texts.field.codeRequired;
  else if (!CODE.test(code)) errors.code = texts.field.codeFormat;

  if (values.type !== "free_shipping") {
    const text = values.value.trim();
    const valid =
      AMOUNT.test(text) &&
      decimal(text).gt(0) &&
      decimal(text).lte(values.type === "percent" ? 100 : 21474836.47);
    if (!valid)
      errors.value =
        values.type === "percent" ? texts.field.percent : texts.field.fixed;
  }

  if (!/^[A-Za-z]{3}$/.test(values.currency.trim()))
    errors.currency = texts.field.currency;

  if (values.validTo !== "") {
    const start = values.validFrom !== "" ? values.validFrom : today;
    if (values.validTo < start) errors.validTo = texts.field.validTo;
  }

  const maxUses =
    values.maxUses.trim() === "" ? undefined : wholeNumber(values.maxUses);
  if (maxUses === null) errors.maxUses = texts.field.wholeNumber;
  const perCustomer =
    values.maxUsesPerCustomer.trim() === ""
      ? undefined
      : wholeNumber(values.maxUsesPerCustomer);
  if (perCustomer === null) errors.maxUsesPerCustomer = texts.field.wholeNumber;
  else if (
    perCustomer !== undefined &&
    typeof maxUses === "number" &&
    perCustomer > maxUses
  ) {
    errors.maxUsesPerCustomer = texts.field.perCustomer;
  }

  const minOrder = values.minOrderTotal.trim();
  if (
    minOrder !== "" &&
    (!AMOUNT.test(minOrder) || decimal(minOrder).gt(21474836.47))
  ) {
    errors.minOrderTotal = texts.field.minOrderTotal;
  }

  if (parseIdList(values.productIds).length > MAX_SCOPE_IDS)
    errors.productIds = texts.field.scopeTooMany;
  if (parseIdList(values.categoryIds).length > MAX_SCOPE_IDS)
    errors.categoryIds = texts.field.scopeTooMany;

  return errors;
}

/** Builds the request body; only call it for values that passed validateCodeForm. */
export function toCreateCodeBody(values: CodeFormValues): CreateCodeBody {
  const body: CreateCodeBody = {
    code: values.code.trim().toUpperCase(),
    type: values.type,
    currency: values.currency.trim().toUpperCase(),
  };
  if (values.type !== "free_shipping")
    body.value = decimal(values.value).toNumber();
  if (values.validFrom !== "")
    body.validFrom = `${values.validFrom}T00:00:00.000Z`;
  // "Valid to" is the last day the code works: the end of that day in UTC.
  if (values.validTo !== "") body.validTo = `${values.validTo}T23:59:59.000Z`;
  if (values.maxUses.trim() !== "")
    body.maxUses = Number(values.maxUses.trim());
  if (values.maxUsesPerCustomer.trim() !== "")
    body.maxUsesPerCustomer = Number(values.maxUsesPerCustomer.trim());
  if (values.minOrderTotal.trim() !== "")
    body.minOrderTotal = decimal(values.minOrderTotal).toNumber();
  // Left out when empty, so an unscoped code is sent exactly as before MAR-21.
  const productIds = parseIdList(values.productIds);
  const categoryIds = parseIdList(values.categoryIds);
  if (productIds.length > 0) body.productIds = productIds;
  if (categoryIds.length > 0) body.categoryIds = categoryIds;
  if (values.campaignId.trim()) body.campaignId = values.campaignId.trim();
  return body;
}

export function codeFormValues(code: DiscountCode): CodeFormValues {
  return {
    code: code.code,
    type: code.type,
    value: String(code.value),
    currency: code.currency,
    validFrom: code.validFrom.slice(0, 10),
    validTo: code.validTo?.slice(0, 10) ?? "",
    maxUses: code.maxUses?.toString() ?? "",
    maxUsesPerCustomer: code.maxUsesPerCustomer?.toString() ?? "",
    minOrderTotal: code.minOrderTotal?.toString() ?? "",
    productIds: code.productIds.join(", "),
    categoryIds: code.categoryIds.join(", "),
    campaignId: code.campaignId ?? "",
  };
}

/** Send only changed fields. Unchanged dates retain their original time of day. */
export function toUpdateCodeBody(
  values: CodeFormValues,
  original: CodeFormValues,
): UpdateCodeBody {
  const create = toCreateCodeBody(values);
  const patch: UpdateCodeBody = {};
  if (values.code !== original.code) patch.code = create.code;
  if (values.type !== original.type) patch.type = create.type;
  if (values.value !== original.value || values.type !== original.type)
    patch.value = create.value ?? 0;
  if (values.currency !== original.currency) patch.currency = create.currency;
  if (values.validFrom !== original.validFrom)
    patch.validFrom = create.validFrom ?? new Date().toISOString();
  if (values.validTo !== original.validTo)
    patch.validTo = create.validTo ?? null;
  if (values.maxUses !== original.maxUses)
    patch.maxUses = create.maxUses ?? null;
  if (values.maxUsesPerCustomer !== original.maxUsesPerCustomer)
    patch.maxUsesPerCustomer = create.maxUsesPerCustomer ?? null;
  if (values.minOrderTotal !== original.minOrderTotal)
    patch.minOrderTotal = create.minOrderTotal ?? null;
  if (values.productIds !== original.productIds)
    patch.productIds = create.productIds ?? [];
  if (values.categoryIds !== original.categoryIds)
    patch.categoryIds = create.categoryIds ?? [];
  if (values.campaignId !== original.campaignId)
    patch.campaignId = create.campaignId ?? null;
  return patch;
}

const fallbackFieldText: Partial<Record<FieldName, string>> = {
  code: texts.field.codeFormat,
  currency: texts.field.currency,
  validTo: texts.field.validTo,
  maxUses: texts.field.wholeNumber,
  maxUsesPerCustomer: texts.field.wholeNumber,
  minOrderTotal: texts.field.minOrderTotal,
  productIds: texts.field.scopeIds,
  categoryIds: texts.field.scopeIds,
  campaignId: "Enter an existing campaign ID.",
};

/**
 * Turns the API's fieldErrors into our texts from 6.1, never the API's technical message.
 * Fields without a text of their own (e.g. validFrom) are only covered by the message box.
 */
export function mapApiFieldErrors(
  apiFieldErrors: Record<string, string[]>,
  values: CodeFormValues,
  today: string,
): FieldErrors {
  const local = validateCodeForm(values, today);
  const errors: FieldErrors = {};
  for (const key of Object.keys(apiFieldErrors)) {
    if (!fieldOrder.includes(key as FieldName)) continue;
    const field = key as FieldName;
    const text =
      local[field] ??
      (field === "value"
        ? values.type === "percent"
          ? texts.field.percent
          : texts.field.fixed
        : fallbackFieldText[field]);
    if (text) errors[field] = text;
  }
  return errors;
}

export function firstErrorField(errors: FieldErrors): FieldName | undefined {
  return fieldOrder.find((field) => errors[field] !== undefined);
}

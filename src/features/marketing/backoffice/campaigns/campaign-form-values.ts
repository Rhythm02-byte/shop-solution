import { campaignInputSchema } from "./campaign.schema";
import type { CampaignBody } from "./campaign-client";
import { campaignTexts } from "./campaign-texts";

// Form state of the campaign editor (MAR-24). Fields exactly as MAR-22's CampaignInput: name,
// subject, body. No segment (MAR-38) and no schedule (MAR-26).

export const fieldNames = ["name", "subject", "body"] as const;
export type FieldName = (typeof fieldNames)[number];
export type CampaignFormValues = Record<FieldName, string>;
export type FieldErrors = Partial<Record<FieldName, string>>;

export const emptyValues: CampaignFormValues = {
  name: "",
  subject: "",
  body: "",
};

const t = campaignTexts.field;

/** Our texts for the rules of campaignInputSchema (campaign.schema.ts, MAR-22). */
export function validateCampaignForm(values: CampaignFormValues): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  const subject = values.subject.trim();
  if (!name) errors.name = t.nameRequired;
  else if (name.length > 200) errors.name = t.nameLong;
  if (!subject) errors.subject = t.subjectRequired;
  else if (subject.length > 300) errors.subject = t.subjectLong;
  if (!values.body.trim()) errors.body = t.bodyRequired;
  // Safety net: the shared schema must agree, so the server never rejects what we accept.
  if (
    Object.keys(errors).length === 0 &&
    !campaignInputSchema.safeParse(toCampaignBody(values)).success
  ) {
    errors.body = campaignTexts.checkFields;
  }
  return errors;
}

export function firstErrorField(errors: FieldErrors) {
  return fieldNames.find((field) => errors[field]);
}

/** API fieldErrors → one text per field: ours when we know the rule, else the API's message. */
export function mapApiFieldErrors(
  fieldErrors: Record<string, string[]>,
  values: CampaignFormValues,
): FieldErrors {
  const ours = validateCampaignForm(values);
  const mapped: FieldErrors = {};
  for (const field of fieldNames) {
    const messages = fieldErrors[field];
    if (messages?.length) mapped[field] = ours[field] ?? messages[0];
  }
  return mapped;
}

/** Exactly CampaignInput (MAR-22). PATCH requires all three fields, so edits send them all. */
export function toCampaignBody(values: CampaignFormValues): CampaignBody {
  return {
    name: values.name.trim(),
    subject: values.subject.trim(),
    body: values.body.trim(),
  };
}

export function isUnchanged(
  values: CampaignFormValues,
  saved: CampaignFormValues,
) {
  const a = toCampaignBody(values);
  const b = toCampaignBody(saved);
  return a.name === b.name && a.subject === b.subject && a.body === b.body;
}

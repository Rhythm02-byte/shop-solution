import { z } from "zod";
import { campaignDraftSuggestionSchema } from "./campaign-draft.schema";

// Browser-side calls for the campaign and Outbox screens (contracts/marketing.yaml, MAR-24).
// Same pattern as discount-code-client.ts (MAR-16): same-origin fetch with the session cookie and a
// discriminated result. It also reads MAR-22's answers: `issues` on POST /campaigns (instead of
// fieldErrors), 409 not_editable / not_sendable and 422 on send. Pages never touch Prisma.

const API_BASE = "/api/v1/marketing";

export const campaignStatuses = ["draft", "scheduled", "sent"] as const;
export type CampaignStatus = (typeof campaignStatuses)[number];

export const campaignSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  subject: z.string(),
  body: z.string(),
  status: z.enum(campaignStatuses),
  scheduledAt: z.string().nullable().optional(),
  sentAt: z.string().nullable(),
});

export const campaignDetailSchema = campaignSchema.extend({
  recipientCount: z.number().int(),
});

export const campaignSummarySchema = campaignSchema
  .omit({ body: true })
  .extend({
    recipientCount: z.number().int(),
  });

export type Campaign = z.infer<typeof campaignSchema>;
export type CampaignDetail = z.infer<typeof campaignDetailSchema>;
export type CampaignSummary = z.infer<typeof campaignSummarySchema>;

/** Body of POST /campaigns and PATCH /campaigns/{id} (CampaignInput; PATCH needs all three). */
export type CampaignBody = { name: string; subject: string; body: string };

export const sendResultSchema = z.object({
  campaignId: z.string(),
  status: z.literal("sent"),
  recipientCount: z.number().int(),
});

export const emailKinds = ["confirmation", "campaign"] as const;
export type EmailKind = (typeof emailKinds)[number];

export const outboxEmailSummarySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(emailKinds),
  to: z.string(),
  subject: z.string(),
  campaignId: z.string().nullable(),
  campaignName: z.string().nullable(),
  sentAt: z.string(),
  openedAt: z.string().nullable().optional(),
});

export const outboxEmailSchema = outboxEmailSummarySchema.extend({
  body: z.string(),
  htmlBody: z.string().nullable(),
});

export type OutboxEmailSummary = z.infer<typeof outboxEmailSummarySchema>;
export type OutboxEmail = z.infer<typeof outboxEmailSchema>;

const outboxPageSchema = z.object({
  items: z.array(outboxEmailSummarySchema),
  nextCursor: z.string().nullable(),
});

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().optional(),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    issues: z
      .array(
        z.object({
          path: z.array(z.union([z.string(), z.number()])),
          message: z.string(),
        }),
      )
      .optional(),
  }),
});

export type ApiFailure =
  | { kind: "unauthorized" }
  | { kind: "forbidden" }
  | { kind: "not_found"; code: string }
  | { kind: "conflict"; code: string; message: string }
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  | { kind: "unprocessable"; code: string; message: string }
  | { kind: "unavailable" };

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; error: ApiFailure };

const unavailable = { ok: false, error: { kind: "unavailable" } } as const;

function toFieldErrors(error: z.infer<typeof errorSchema>["error"]) {
  if (error.fieldErrors && Object.keys(error.fieldErrors).length > 0)
    return error.fieldErrors;
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues ?? []) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

export async function campaignApi<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        accept: "application/json",
        ...(init?.body ? { "content-type": "application/json" } : {}),
      },
    });
  } catch {
    return unavailable;
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }

  if (response.ok) {
    const parsed = z.object({ data: schema }).safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data.data } : unavailable;
  }

  if (response.status === 401)
    return { ok: false, error: { kind: "unauthorized" } };
  if (response.status === 403)
    return { ok: false, error: { kind: "forbidden" } };

  const parsedError = errorSchema.safeParse(body);
  if (!parsedError.success) return unavailable;
  const { code, message = "" } = parsedError.data.error;
  switch (response.status) {
    case 404:
      return { ok: false, error: { kind: "not_found", code } };
    case 409:
      return { ok: false, error: { kind: "conflict", code, message } };
    case 422:
      return { ok: false, error: { kind: "unprocessable", code, message } };
    case 400: {
      const fieldErrors = toFieldErrors(parsedError.data.error);
      return Object.keys(fieldErrors).length > 0
        ? { ok: false, error: { kind: "invalid", fieldErrors } }
        : unavailable;
    }
    default:
      return unavailable;
  }
}

const id = (value: string) => encodeURIComponent(value);

export function fetchCampaigns(status: CampaignStatus | "all") {
  const query = status === "all" ? "" : `?status=${status}`;
  return campaignApi(`/campaigns${query}`, z.array(campaignSummarySchema));
}

export function fetchCampaign(campaignId: string) {
  return campaignApi(`/campaigns/${id(campaignId)}`, campaignDetailSchema);
}

export function generateCampaignDraft(brief: string) {
  return campaignApi("/campaigns/ai-draft", campaignDraftSuggestionSchema, {
    method: "POST",
    body: JSON.stringify({ brief }),
  });
}

export function createCampaign(body: CampaignBody) {
  return campaignApi("/campaigns", campaignSchema, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateCampaign(campaignId: string, body: CampaignBody) {
  return campaignApi(`/campaigns/${id(campaignId)}`, campaignSchema, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Irreversible. Callers must never retry this automatically. */
export function sendCampaign(campaignId: string) {
  return campaignApi(`/campaigns/${id(campaignId)}/send`, sendResultSchema, {
    method: "POST",
  });
}

export function scheduleCampaign(campaignId: string, scheduledAt: string) {
  return campaignApi(`/campaigns/${id(campaignId)}/schedule`, campaignSchema, {
    method: "POST",
    body: JSON.stringify({ scheduledAt }),
  });
}

export function cancelScheduledCampaign(campaignId: string) {
  return campaignApi(`/campaigns/${id(campaignId)}/schedule`, campaignSchema, {
    method: "DELETE",
  });
}

export function fetchRecipientCount(campaignId: string) {
  return campaignApi(
    `/campaigns/${id(campaignId)}/recipients/count`,
    z.object({ count: z.number().int() }),
  );
}

export type OutboxFilter = {
  kind: EmailKind | "all";
  campaignId: string;
  q: string;
};

export function outboxQuery(
  { kind, campaignId, q }: OutboxFilter,
  cursor?: string,
) {
  const params = new URLSearchParams();
  if (kind !== "all") params.set("kind", kind);
  if (campaignId) params.set("campaignId", campaignId);
  if (q.trim()) params.set("q", q.trim());
  if (cursor) params.set("cursor", cursor);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function fetchOutbox(filter: OutboxFilter, cursor?: string) {
  return campaignApi(`/outbox${outboxQuery(filter, cursor)}`, outboxPageSchema);
}

export function fetchOutboxEmail(emailId: string) {
  return campaignApi(`/outbox/${id(emailId)}`, outboxEmailSchema);
}

export function openOutboxEmail(emailId: string) {
  return campaignApi(`/outbox/${id(emailId)}/open`, outboxEmailSchema, {
    method: "POST",
  });
}

export { loginUrl } from "../discounts/discount-code-client";

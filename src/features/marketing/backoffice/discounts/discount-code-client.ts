import { z } from "zod";
import { pageQuery } from "../shared/list-pages";

// Browser-side calls to our public API (contracts/marketing.yaml). Pages never touch Prisma.

const API_BASE = "/api/v1/marketing";

export const discountCodeSchema = z.object({
  id: z.string().min(1),
  code: z.string(),
  type: z.enum(["percent", "fixed", "free_shipping"]),
  value: z.number(),
  currency: z.string(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  maxUses: z.number().int().nullable(),
  maxUsesPerCustomer: z.number().int().nullable(),
  campaignId: z.string().nullable().default(null),
  minOrderTotal: z.number().nullable(),
  active: z.boolean(),
  // MAR-21: scope. Missing (older answers) = whole cart.
  productIds: z.array(z.string()).default([]),
  categoryIds: z.array(z.string()).default([]),
});

export type DiscountCode = z.infer<typeof discountCodeSchema>;

const sessionSchema = z.object({
  name: z.string(),
  roles: z.array(z.string()),
});

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().optional(),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  }),
});

export type ApiFailure =
  | { kind: "unauthorized" }
  | { kind: "forbidden" }
  | { kind: "not_found"; code: string }
  | { kind: "conflict"; code: string }
  | { kind: "invalid"; fieldErrors: Record<string, string[]> }
  | { kind: "unavailable" };

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; error: ApiFailure };

const unavailable = { ok: false, error: { kind: "unavailable" } } as const;

export async function apiRequest<T>(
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

  const parsedError = errorSchema.safeParse(body);
  const code = parsedError.success ? parsedError.data.error.code : "";
  switch (response.status) {
    case 401:
      return { ok: false, error: { kind: "unauthorized" } };
    case 403:
      return { ok: false, error: { kind: "forbidden" } };
    case 404:
      return parsedError.success
        ? { ok: false, error: { kind: "not_found", code } }
        : unavailable;
    case 409:
      return parsedError.success
        ? { ok: false, error: { kind: "conflict", code } }
        : unavailable;
    case 400: {
      const fieldErrors = parsedError.success
        ? parsedError.data.error.fieldErrors
        : undefined;
      return fieldErrors && Object.keys(fieldErrors).length > 0
        ? { ok: false, error: { kind: "invalid", fieldErrors } }
        : unavailable;
    }
    default:
      return unavailable;
  }
}

export type CodeFilter = "all" | "active" | "inactive";

export function fetchSession() {
  return apiRequest("/me", sessionSchema);
}

/** One page of codes ("Pages" in docs/ui-spec.md): asks for one more than it shows. */
export function fetchCodes(filter: CodeFilter, page = 1) {
  const params = new URLSearchParams(pageQuery(page));
  if (filter !== "all") params.set("active", String(filter === "active"));
  return apiRequest(`/discounts/codes?${params}`, z.array(discountCodeSchema));
}

export type CreateCodeBody = {
  code: string;
  type: DiscountCode["type"];
  value?: number;
  currency: string;
  validFrom?: string;
  validTo?: string;
  maxUses?: number;
  maxUsesPerCustomer?: number;
  minOrderTotal?: number;
  productIds?: string[];
  categoryIds?: string[];
  campaignId?: string;
};

export function createCode(body: CreateCodeBody) {
  return apiRequest("/discounts/codes", discountCodeSchema, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type UpdateCodeBody = Partial<
  Omit<
    CreateCodeBody,
    | "validTo"
    | "maxUses"
    | "maxUsesPerCustomer"
    | "minOrderTotal"
    | "campaignId"
  >
> & {
  validTo?: string | null;
  maxUses?: number | null;
  maxUsesPerCustomer?: number | null;
  minOrderTotal?: number | null;
  campaignId?: string | null;
};

export function fetchCode(id: string) {
  return apiRequest(
    "/discounts/codes/" + encodeURIComponent(id),
    discountCodeSchema,
  );
}

export function updateCode(id: string, body: UpdateCodeBody) {
  return apiRequest(
    "/discounts/codes/" + encodeURIComponent(id),
    discountCodeSchema,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

export function deactivateCode(id: string) {
  return apiRequest(
    `/discounts/codes/${encodeURIComponent(id)}/deactivate`,
    discountCodeSchema,
    { method: "POST" },
  );
}

export function loginUrl(returnTo: string) {
  return `/login?next=${encodeURIComponent(returnTo)}&reason=session_ended`;
}

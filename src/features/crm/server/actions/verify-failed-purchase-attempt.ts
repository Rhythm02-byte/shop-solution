import "server-only";

import { z } from "zod";
import { supportExternalIdSchema } from "../../schemas/support.schema";
import { SupportError, supportNotFound } from "../support.error";

const failedAttemptSchema = z.object({
  data: z.object({
    attemptId: supportExternalIdSchema,
    customerId: supportExternalIdSchema,
    status: z.literal("failed"),
  }),
});

const missingAttemptSchema = z.object({
  error: z.object({ code: z.literal("ATTEMPT_NOT_FOUND") }),
});

function verificationUnavailable(): never {
  throw new SupportError(
    503,
    "DEPENDENCY_UNAVAILABLE",
    "Failed-purchase verification is not available yet. Please contact support with the attempt reference.",
  );
}

// The ticket service authorizes access to the customer before calling this.
export async function verifyFailedPurchaseAttempt(
  customerId: string,
  attemptId: string,
) {
  const endpoint = process.env.CRM_STOREFRONT_ATTEMPT_LOOKUP_URL;
  const token = process.env.CRM_STOREFRONT_ATTEMPT_LOOKUP_TOKEN;
  if (!endpoint || !token) verificationUnavailable();

  const url = URL.parse(endpoint);
  if (
    !url ||
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      ))
  )
    verificationUnavailable();

  url.searchParams.set("customerId", customerId);
  url.searchParams.set("attemptId", attemptId);

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (response.status === 200 || response.status === 404)
      body = await response.json().catch(() => undefined);
  } catch {
    verificationUnavailable();
  }

  if (response.status === 404 && missingAttemptSchema.safeParse(body).success)
    supportNotFound();
  if (response.status !== 200) verificationUnavailable();

  const result = failedAttemptSchema.safeParse(body);
  if (!result.success || result.data.data.attemptId !== attemptId)
    throw new SupportError(
      502,
      "INVALID_UPSTREAM_RESPONSE",
      "Storefront returned an invalid purchase-attempt response.",
    );
  if (result.data.data.customerId !== customerId) supportNotFound();
}

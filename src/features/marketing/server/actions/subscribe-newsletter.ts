import "server-only";

import { z } from "zod";
import { resolveShopCustomer } from "@/features/admin-identity/server";
import { subscribeSchema } from "../../schemas/newsletter.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import {
  buildConfirmationEmail,
  createNewsletterToken,
} from "../../utils/newsletter-email";
import { appBaseUrl } from "../app-base-url";
import { consentTransaction } from "../consent-transaction";

export type SubscribeResult = { status: "pending" | "subscribed" };

// A signed-in customer is linked to the subscription. Guests, and a login that cannot be
// checked right now, still subscribe: the email address is all the newsletter needs.
async function signedInCustomerId(headers: Headers) {
  const result = await resolveShopCustomer(headers);
  return result.kind === "authenticated" ? result.customerId : null;
}

/**
 * Newsletter sign-up with double opt-in. Storefront's server code can call this directly;
 * browsers use POST /api/v1/marketing/newsletter/subscribe. Throws a ZodError for invalid input.
 */
export async function subscribeToNewsletter(
  input: unknown,
  headers: Headers,
): Promise<SubscribeResult> {
  const { email, source = "subscribe_api" } = subscribeSchema.parse(input);
  const customerId = await signedInCustomerId(headers);
  return consentTransaction(async (tx) => {
    const existing = await tx.newsletterSubscriber.findUnique({
      where: { email },
    });
    const occurredAt = new Date();
    if (existing && existing.status !== "unsubscribed") {
      await tx.marketingConsentEvent.create({
        data: {
          subscriberId: existing.id,
          action: "subscribe",
          source,
          occurredAt,
          resultingStatus: existing.status,
          changed: false,
        },
      });
      return { status: existing.status };
    }
    const token = createNewsletterToken();
    const pending = {
      status: "pending" as const,
      token,
      consentSource: source,
      emails: {
        create: {
          kind: "confirmation" as const,
          to: email,
          ...buildConfirmationEmail(appBaseUrl(), token),
        },
      },
      consentHistory: {
        create: {
          action: "subscribe" as const,
          source,
          occurredAt,
          resultingStatus: "pending" as const,
          changed: true,
        },
      },
    };
    if (existing) {
      await tx.newsletterSubscriber.update({
        where: { id: existing.id },
        data: {
          ...pending,
          consentAt: null,
          unsubscribedAt: null,
          ...(customerId && { customerId }),
        },
      });
    } else {
      await tx.newsletterSubscriber.create({
        data: { email, customerId, ...pending },
      });
    }
    return { status: "pending" };
  });
}

// POST /newsletter/subscribe (public: guests and signed-in customers)
export async function subscribeNewsletterHandler(request: Request) {
  try {
    const result = await subscribeToNewsletter(
      await readJsonBody(request),
      request.headers,
    );
    return ok(result, 202);
  } catch (error) {
    if (error instanceof z.ZodError) return invalidInput(error);
    throw error;
  }
}

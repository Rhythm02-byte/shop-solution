import "server-only";

import { z } from "zod";
import { resolveShopCustomer } from "@/features/admin-identity/server";
import { Prisma, type NewsletterSubscriber } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { subscribeSchema } from "../../schemas/newsletter.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import {
  buildConfirmationEmail,
  createNewsletterToken,
} from "../../utils/newsletter-email";

export type SubscribeResult = { status: "pending" | "subscribed" };

/** The shop's public address, used in the links of Marketing's emails. */
export function appBaseUrl() {
  return process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000";
}

// A signed-in customer is linked to the subscription. Guests, and a login that cannot be
// checked right now, still subscribe: the email address is all the newsletter needs.
async function signedInCustomerId(headers: Headers) {
  const result = await resolveShopCustomer(headers);
  return result.kind === "authenticated" ? result.customerId : null;
}

// One subscriber per email address. A pending one gets no second email, a subscribed one stays
// subscribed, an unsubscribed one starts double opt-in again with a new token.
async function subscribeExisting(
  existing: NewsletterSubscriber,
  customerId: string | null,
): Promise<SubscribeResult> {
  if (existing.status !== "unsubscribed") return { status: existing.status };

  const token = createNewsletterToken();
  await db.$transaction([
    db.newsletterSubscriber.update({
      where: { id: existing.id },
      data: {
        status: "pending",
        token,
        consentAt: null,
        unsubscribedAt: null,
        ...(customerId && { customerId }),
      },
    }),
    db.marketingOutboxEmail.create({
      data: {
        kind: "confirmation",
        to: existing.email,
        subscriberId: existing.id,
        ...buildConfirmationEmail(appBaseUrl(), token),
      },
    }),
  ]);
  return { status: "pending" };
}

/**
 * Newsletter sign-up with double opt-in. Storefront's server code can call this directly;
 * browsers use POST /api/v1/marketing/newsletter/subscribe. Throws a ZodError for invalid input.
 */
export async function subscribeToNewsletter(
  input: unknown,
  headers: Headers,
): Promise<SubscribeResult> {
  const { email } = subscribeSchema.parse(input);
  const customerId = await signedInCustomerId(headers);

  const existing = await db.newsletterSubscriber.findUnique({
    where: { email },
  });
  if (existing) return subscribeExisting(existing, customerId);

  const token = createNewsletterToken();
  try {
    await db.newsletterSubscriber.create({
      data: {
        email,
        customerId,
        token,
        emails: {
          create: {
            kind: "confirmation",
            to: email,
            ...buildConfirmationEmail(appBaseUrl(), token),
          },
        },
      },
    });
    return { status: "pending" };
  } catch (error) {
    // Two requests with the same new email at once: the unique index lets only one win.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const winner = await db.newsletterSubscriber.findUnique({
        where: { email },
      });
      if (winner) return subscribeExisting(winner, customerId);
    }
    throw error;
  }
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

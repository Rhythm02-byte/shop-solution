import "server-only";

import { db } from "@/server/db";
import { newsletterStatusQuerySchema } from "../../schemas/newsletter.schema";
import { fail, invalidInput, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

export async function getNewsletterStatus(email: string) {
  const subscriber = await db.newsletterSubscriber.findUnique({
    where: { email },
    select: {
      email: true,
      status: true,
      consentSource: true,
      consentAt: true,
      unsubscribedAt: true,
    },
  });
  if (!subscriber) return null;
  return {
    email: subscriber.email,
    status: subscriber.status,
    consentSource: subscriber.consentSource,
    consentAt: subscriber.consentAt?.toISOString() ?? null,
    unsubscribedAt: subscriber.unsubscribedAt?.toISOString() ?? null,
  };
}

export function getNewsletterStatusHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const query = newsletterStatusQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!query.success) return invalidInput(query.error);
    const status = await getNewsletterStatus(query.data.email);
    return status
      ? ok(status)
      : fail(404, "subscriber_not_found", "Email is not registered.");
  });
}

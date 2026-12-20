import "server-only";

import { tokenQuerySchema } from "../../schemas/newsletter.schema";
import { redirectToNewsletterResult } from "../../utils/newsletter-result";
import { consentTransaction } from "../consent-transaction";

export type UnsubscribeResult = "unsubscribed" | "invalid";

// Works for pending and subscribed people. Repeating it is harmless: the token stays on the
// subscriber, so a second call still finds them and answers "unsubscribed".
export async function unsubscribeNewsletter(
  token: string,
): Promise<UnsubscribeResult> {
  return consentTransaction(async (tx) => {
    const subscriber = await tx.newsletterSubscriber.findUnique({
      where: { token },
    });
    if (!subscriber) return "invalid";
    const occurredAt = new Date();
    const changed = subscriber.status !== "unsubscribed";
    if (changed) {
      const { count } = await tx.newsletterSubscriber.updateMany({
        where: { token, status: { not: "unsubscribed" } },
        data: { status: "unsubscribed", unsubscribedAt: occurredAt },
      });
      if (count !== 1) return "invalid";
    }
    await tx.marketingConsentEvent.create({
      data: {
        subscriberId: subscriber.id,
        action: "unsubscribe",
        source: "unsubscribe_link",
        occurredAt,
        resultingStatus: "unsubscribed",
        changed,
      },
    });
    return "unsubscribed";
  });
}

// GET /newsletter/unsubscribe?token= (public: the link in every newsletter email)
export async function unsubscribeNewsletterHandler(request: Request) {
  const query = tokenQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return redirectToNewsletterResult(request, "invalid");
  return redirectToNewsletterResult(
    request,
    await unsubscribeNewsletter(query.data.token),
  );
}

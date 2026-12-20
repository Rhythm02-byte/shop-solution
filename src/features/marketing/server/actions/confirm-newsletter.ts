import "server-only";

import { tokenQuerySchema } from "../../schemas/newsletter.schema";
import { redirectToNewsletterResult } from "../../utils/newsletter-result";
import { consentTransaction } from "../consent-transaction";

export type ConfirmResult = "confirmed" | "invalid";

// Only a pending subscriber can be confirmed, and the update checks that in the same statement,
// so a second click finds nobody to confirm. An old confirm link never switches an unsubscribed
// person back on.
export async function confirmNewsletter(token: string): Promise<ConfirmResult> {
  return consentTransaction(async (tx) => {
    const subscriber = await tx.newsletterSubscriber.findUnique({
      where: { token },
    });
    if (!subscriber || subscriber.status !== "pending") return "invalid";
    const occurredAt = new Date();
    const { count } = await tx.newsletterSubscriber.updateMany({
      where: { token, status: "pending" },
      data: { status: "subscribed", consentAt: occurredAt },
    });
    if (count !== 1) return "invalid";
    await tx.marketingConsentEvent.create({
      data: {
        subscriberId: subscriber.id,
        action: "confirm",
        source: "confirmation_link",
        occurredAt,
        resultingStatus: "subscribed",
        changed: true,
      },
    });
    return "confirmed";
  });
}

// GET /newsletter/confirm?token= (public: the link in the confirmation email)
export async function confirmNewsletterHandler(request: Request) {
  const query = tokenQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return redirectToNewsletterResult(request, "invalid");
  return redirectToNewsletterResult(
    request,
    await confirmNewsletter(query.data.token),
  );
}

import "server-only";

import { db } from "@/server/db";
import { tokenQuerySchema } from "../../schemas/newsletter.schema";
import { redirectToNewsletterResult } from "../../utils/newsletter-result";

export type ConfirmResult = "confirmed" | "invalid";

// Only a pending subscriber can be confirmed, and the update checks that in the same statement,
// so a second click finds nobody to confirm. An old confirm link never switches an unsubscribed
// person back on.
export async function confirmNewsletter(token: string): Promise<ConfirmResult> {
  const { count } = await db.newsletterSubscriber.updateMany({
    where: { token, status: "pending" },
    data: { status: "subscribed", consentAt: new Date() },
  });
  return count === 1 ? "confirmed" : "invalid";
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

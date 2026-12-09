import "server-only";

import { db } from "@/server/db";
import { tokenQuerySchema } from "../../schemas/newsletter.schema";
import { redirectToNewsletterResult } from "../../utils/newsletter-result";

export type UnsubscribeResult = "unsubscribed" | "invalid";

// Works for pending and subscribed people. Repeating it is harmless: the token stays on the
// subscriber, so a second call still finds them and answers "unsubscribed".
export async function unsubscribeNewsletter(
  token: string,
): Promise<UnsubscribeResult> {
  const { count } = await db.newsletterSubscriber.updateMany({
    where: { token, status: { not: "unsubscribed" } },
    data: { status: "unsubscribed", unsubscribedAt: new Date() },
  });
  if (count === 1) return "unsubscribed";

  const known = await db.newsletterSubscriber.findUnique({
    where: { token },
    select: { id: true },
  });
  return known ? "unsubscribed" : "invalid";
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

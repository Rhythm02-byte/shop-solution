import { NextResponse } from "next/server";
import { z } from "zod";

// The public page the confirm and unsubscribe links end on. A missing or unknown outcome
// shows "invalid".

export const NEWSLETTER_RESULT_PATH = "/newsletter/result";

const outcomeSchema = z.enum(["confirmed", "unsubscribed", "invalid"]);
export type NewsletterOutcome = z.infer<typeof outcomeSchema>;

export const newsletterResultTexts: Record<
  NewsletterOutcome,
  { heading: string; text: string }
> = {
  confirmed: {
    heading: "Subscription confirmed",
    text: "Thank you. You will now receive our newsletter.",
  },
  unsubscribed: {
    heading: "You are unsubscribed",
    text: "You will not receive our newsletter any more. You can subscribe again at any time.",
  },
  invalid: {
    heading: "This link does not work",
    text: "It may have been used already or it is not complete. If you want our newsletter, please sign up again.",
  },
};

export function parseNewsletterOutcome(
  raw: string | string[] | undefined,
): NewsletterOutcome {
  const parsed = outcomeSchema.safeParse(raw);
  return parsed.success ? parsed.data : "invalid";
}

// Email links are opened in a browser, so they end on a friendly page, not on JSON.
export function redirectToNewsletterResult(
  request: Request,
  outcome: NewsletterOutcome,
) {
  const url = new URL(NEWSLETTER_RESULT_PATH, request.url);
  url.searchParams.set("outcome", outcome);
  return NextResponse.redirect(url, 303);
}

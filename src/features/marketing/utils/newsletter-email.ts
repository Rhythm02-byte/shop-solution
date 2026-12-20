import { randomBytes } from "node:crypto";
import { renderEmailTemplate } from "./email-template";

export const CONFIRM_PATH = "/api/v1/marketing/newsletter/confirm";
export const UNSUBSCRIBE_PATH = "/api/v1/marketing/newsletter/unsubscribe";

export function createNewsletterToken() {
  return randomBytes(32).toString("base64url");
}

function linkWithToken(path: string, baseUrl: string, token: string) {
  const url = new URL(path, baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

export function buildConfirmLink(baseUrl: string, token: string) {
  return linkWithToken(CONFIRM_PATH, baseUrl, token);
}

// The subscriber keeps their token after confirming, so the same token identifies them in the
// unsubscribe link of every newsletter email.
export function buildUnsubscribeLink(baseUrl: string, token: string) {
  return linkWithToken(UNSUBSCRIBE_PATH, baseUrl, token);
}

// The double opt-in email. It is stored in marketing_outbox_email, never sent to a mail server.
export function buildConfirmationEmail(baseUrl: string, token: string) {
  return renderEmailTemplate({
    subject: "Please confirm your newsletter subscription",
    unsubscribeUrl: buildUnsubscribeLink(baseUrl, token),
    content: [
      "Thanks for subscribing to our newsletter.",
      "Please confirm your email address by opening this link:",
      buildConfirmLink(baseUrl, token),
      "If you did not sign up, you can ignore this email.",
    ],
  });
}

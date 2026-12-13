import { buildUnsubscribeLink } from "./newsletter-email";

/** Every campaign email ends with the reader's own unsubscribe link. */
export function buildCampaignEmail(
  campaign: { subject: string; body: string },
  baseUrl: string,
  token: string,
) {
  return {
    subject: campaign.subject,
    body: [
      campaign.body,
      `Unsubscribe: ${buildUnsubscribeLink(baseUrl, token)}`,
    ].join("\n\n"),
  };
}

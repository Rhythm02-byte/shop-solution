import { buildUnsubscribeLink } from "./newsletter-email";

/** Every campaign email ends with the reader's own unsubscribe link. */
export function buildCampaignEmail(
  campaign: { campaignId: string; subject: string; body: string },
  baseUrl: string,
  subscriber: { id: string; token: string },
) {
  return {
    subject: campaign.subject,
    body: [
      campaign.body,
      `Visit our shop: ${new URL(`/m/c/${campaign.campaignId}?s=${subscriber.id}`, baseUrl)}`,
      `Unsubscribe: ${buildUnsubscribeLink(baseUrl, subscriber.token)}`,
    ].join("\n\n"),
  };
}

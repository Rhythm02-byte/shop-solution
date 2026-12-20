import { buildUnsubscribeLink } from "./newsletter-email";
import { renderEmailTemplate } from "./email-template";

/** Every campaign email ends with the reader's own unsubscribe link. */
export function buildCampaignEmail(
  campaign: { campaignId: string; subject: string; body: string },
  baseUrl: string,
  subscriber: { id: string; token: string },
) {
  return renderEmailTemplate({
    subject: campaign.subject,
    unsubscribeUrl: buildUnsubscribeLink(baseUrl, subscriber.token),
    content: [
      campaign.body,
      `Visit our shop: ${new URL(`/m/c/${campaign.campaignId}?s=${subscriber.id}`, baseUrl)}`,
    ],
  });
}

import "server-only";

// Marketing's public server API. Other modules import only from here.
export {
  activePromotionsHandler,
  createPromotionHandler,
  deactivatePromotionHandler,
  getPromotionHandler,
  listPromotionsHandler,
  resetHandler,
  updatePromotionHandler,
  validateDiscountHandler,
} from "./actions/api-handlers";
export {
  subscribeNewsletterHandler,
  subscribeToNewsletter,
  type SubscribeResult,
} from "./actions/subscribe-newsletter";
export { confirmNewsletterHandler } from "./actions/confirm-newsletter";
export { unsubscribeNewsletterHandler } from "./actions/unsubscribe-newsletter";
export { listOutboxEmailsHandler } from "./actions/list-outbox-emails";
export { NewsletterResult } from "../components/newsletter-result";
export { listPublicActivePromotions } from "./services/promotion-service";
export { validateDiscount } from "./services/validate-service";
export { PromotionsScreen } from "../components/promotions-screen";
export { marketingMcpHandler } from "./mcp/handler";
export { createExperimentHandler } from "./actions/create-experiment";
export { listExperimentsHandler } from "./actions/list-experiments";
export { assignExperimentVariantHandler } from "./actions/assign-experiment-variant";
export { recordExperimentConversionHandler } from "./actions/record-experiment-conversion";
export { ExperimentsScreen } from "../components/experiments-screen";
export { ExperimentDemo } from "../components/experiment-demo";
export { createDiscountCodeHandler } from "./actions/create-discount-code";
export { listDiscountCodesHandler } from "./actions/list-discount-codes";
export { getDiscountCodeHandler } from "./actions/get-discount-code";
export { deactivateDiscountCodeHandler } from "./actions/deactivate-discount-code";
export { DiscountCodesScreen } from "../components/discount-codes-screen";
export {
  exportSubscribersHandler,
  listSubscribersHandler,
} from "./actions/list-subscribers";
export { SubscribersScreen } from "../components/subscribers-screen";
export { OutboxScreen } from "../components/outbox-screen";
export { createCampaignHandler } from "./actions/create-campaign";
export { listCampaignsHandler } from "./actions/list-campaigns";
export { getCampaignHandler } from "./actions/get-campaign";
export { updateCampaignHandler } from "./actions/update-campaign";
export { sendCampaignHandler } from "./actions/send-campaign";
export {
  cancelScheduleHandler,
  scheduleCampaignHandler,
} from "./actions/schedule-campaign";
export { sendDueCampaignsHandler } from "./actions/send-due-campaigns";
export { draftCampaignEmailHandler } from "./actions/draft-campaign-email";
export {
  CampaignScreen,
  CampaignsScreen,
} from "../components/campaigns-screen";
export { campaignClickHandler } from "./actions/record-campaign-click";
export { receiveOrderEventHandler } from "./actions/receive-order-event";
export { listCampaignReportsHandler } from "./actions/list-campaign-reports";
export { ReportsScreen } from "../components/reports-screen";
export { DocsLayout } from "../components/docs/docs-layout";
export { DocsContent } from "../components/docs/docs-content";
export { docPages } from "../docs/navigation";
export { openApiJsonResponse, openApiYamlResponse } from "./docs";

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
export { getNewsletterStatusHandler } from "./actions/get-newsletter-status";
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
export { updateDiscountCodeHandler } from "./actions/update-discount-code";
export {
  getOrderDiscounts,
  getOrderDiscountsHandler,
} from "./actions/get-order-discounts";
export { deactivateDiscountCodeHandler } from "./actions/deactivate-discount-code";
export {
  exportSubscribersHandler,
  listSubscribersHandler,
} from "./actions/list-subscribers";
export { createCampaignHandler } from "./actions/create-campaign";
export { listCampaignsHandler } from "./actions/list-campaigns";
export { getCampaignHandler } from "./actions/get-campaign";
export { setCampaignCostHandler } from "./actions/set-campaign-cost";
export { updateCampaignHandler } from "./actions/update-campaign";
export { sendCampaignHandler } from "./actions/send-campaign";
export {
  cancelScheduleHandler,
  scheduleCampaignHandler,
} from "./actions/schedule-campaign";
export {
  sendDueCampaignsHandler,
  scheduledCampaignsHandler,
} from "./actions/send-due-campaigns";
export { draftCampaignEmailHandler } from "./actions/draft-campaign-email";
export { campaignClickHandler } from "./actions/record-campaign-click";
export { receiveOrderEventHandler } from "./actions/receive-order-event";
export { listCampaignReportsHandler } from "./actions/list-campaign-reports";
export { getKpis, getKpisHandler } from "./actions/get-kpis";
export { getSessionHandler } from "./actions/get-session";
export { countRecipientsHandler } from "./actions/count-campaign-recipients";
export {
  getOutboxEmailHandler,
  listOutboxHandler,
  openOutboxEmailHandler,
} from "./actions/read-outbox";
export { exportCampaignReportsHandler } from "./actions/export-campaign-reports";
export { getCampaignReportHandler } from "./actions/get-campaign-report";
export { DocsLayout } from "../components/docs/docs-layout";
export { DocsContent } from "../components/docs/docs-content";
export { docPages } from "../docs/navigation";
export { openApiJsonResponse, openApiYamlResponse } from "./docs";
export { marketingHealthHandler } from "./actions/get-health";

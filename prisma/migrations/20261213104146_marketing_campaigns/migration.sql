-- CreateEnum
CREATE TYPE "MarketingCampaignStatus" AS ENUM ('draft', 'scheduled', 'sent');

-- AlterEnum
ALTER TYPE "MarketingEmailKind" ADD VALUE 'campaign';

-- AlterTable
ALTER TABLE "marketing_outbox_email" ADD COLUMN     "campaignId" TEXT;

-- CreateTable
CREATE TABLE "marketing_campaign" (
    "campaignId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "MarketingCampaignStatus" NOT NULL DEFAULT 'draft',
    "scheduledAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_campaign_pkey" PRIMARY KEY ("campaignId")
);

-- CreateIndex
CREATE INDEX "marketing_campaign_status_scheduledAt_idx" ON "marketing_campaign"("status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "marketing_campaign" ADD CONSTRAINT "marketing_campaign_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_outbox_email" ADD CONSTRAINT "marketing_outbox_email_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "MarketingAttributionSource" AS ENUM ('code', 'link');

-- CreateTable
CREATE TABLE "marketing_campaign_click" (
    "token" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "subscriberId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_campaign_click_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "marketing_attribution" (
    "orderId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "source" "MarketingAttributionSource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_attribution_pkey" PRIMARY KEY ("orderId")
);

-- CreateIndex
CREATE INDEX "marketing_campaign_click_campaignId_idx" ON "marketing_campaign_click"("campaignId");

-- CreateIndex
CREATE INDEX "marketing_attribution_campaignId_idx" ON "marketing_attribution"("campaignId");

-- AddForeignKey
ALTER TABLE "marketing_campaign_click" ADD CONSTRAINT "marketing_campaign_click_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_attribution" ADD CONSTRAINT "marketing_attribution_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

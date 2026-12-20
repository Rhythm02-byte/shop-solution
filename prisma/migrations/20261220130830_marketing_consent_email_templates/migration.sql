-- CreateEnum
CREATE TYPE "MarketingConsentAction" AS ENUM ('subscribe', 'confirm', 'unsubscribe');

-- AlterTable
ALTER TABLE "marketing_outbox_email" ADD COLUMN     "htmlBody" TEXT;

-- AlterTable
ALTER TABLE "newsletter_subscriber" ADD COLUMN     "consentSource" TEXT;

-- CreateTable
CREATE TABLE "marketing_consent_event" (
    "id" TEXT NOT NULL,
    "subscriberId" TEXT NOT NULL,
    "action" "MarketingConsentAction" NOT NULL,
    "source" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resultingStatus" "NewsletterSubscriberStatus" NOT NULL,
    "changed" BOOLEAN NOT NULL,

    CONSTRAINT "marketing_consent_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "marketing_consent_event_subscriberId_occurredAt_idx" ON "marketing_consent_event"("subscriberId", "occurredAt");

-- AddForeignKey
ALTER TABLE "marketing_consent_event" ADD CONSTRAINT "marketing_consent_event_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "newsletter_subscriber"("id") ON DELETE CASCADE ON UPDATE CASCADE;

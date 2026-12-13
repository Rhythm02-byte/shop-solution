-- CreateEnum
CREATE TYPE "MarketingVariant" AS ENUM ('A', 'B');

-- CreateTable
CREATE TABLE "marketing_experiment" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "variantA" TEXT NOT NULL,
    "variantB" TEXT NOT NULL,
    "percentA" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_experiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketing_experiment_visitor" (
    "experimentId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "variant" "MarketingVariant" NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "convertedAt" TIMESTAMP(3),

    CONSTRAINT "marketing_experiment_visitor_pkey" PRIMARY KEY ("experimentId","visitorId")
);

-- AddForeignKey
ALTER TABLE "marketing_experiment_visitor" ADD CONSTRAINT "marketing_experiment_visitor_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "marketing_experiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

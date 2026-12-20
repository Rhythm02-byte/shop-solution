-- CreateTable
CREATE TABLE "marketing_rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_rate_limit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "marketing_rate_limit_expiresAt_idx" ON "marketing_rate_limit"("expiresAt");

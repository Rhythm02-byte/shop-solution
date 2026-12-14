-- AlterTable
ALTER TABLE "invoice_line" ADD COLUMN     "commissionBasisPoints" INTEGER,
ADD COLUMN     "commissionMinor" INTEGER,
ADD COLUMN     "sellerId" TEXT;

-- CreateIndex
CREATE INDEX "invoice_line_sellerId_idx" ON "invoice_line"("sellerId");

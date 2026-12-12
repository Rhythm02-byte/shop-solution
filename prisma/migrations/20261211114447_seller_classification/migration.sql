-- CreateEnum
CREATE TYPE "SellerClassification" AS ENUM ('INTERNAL', 'EXTERNAL');

-- AlterTable
ALTER TABLE "seller" ADD COLUMN     "classification" "SellerClassification" NOT NULL DEFAULT 'EXTERNAL';

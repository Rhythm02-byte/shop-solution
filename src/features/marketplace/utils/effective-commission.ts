import type { SellerClassification } from "../types/marketplace";

/** Returns the effective rate for a seller using the canonical Prisma classification. */
export function effectiveCommissionBasisPoints(seller: {
  classification: Uppercase<SellerClassification>;
  commissionBasisPoints: number;
}): number {
  return seller.classification === "INTERNAL"
    ? 0
    : seller.commissionBasisPoints;
}

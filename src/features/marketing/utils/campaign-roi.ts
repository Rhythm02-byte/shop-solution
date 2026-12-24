import { money } from "./money";

type Amounts = {
  /** Order value before the discount, in cents. */
  grossMinor: number;
  discountMinor: number;
  refundsMinor: number;
  /** What the campaign cost, in cents. null = not entered yet. */
  costMinor: number | null;
};

/**
 * Return on investment of one campaign (MAR-39): revenue minus refunds minus discounts, compared
 * with the campaign cost. Saved order totals are already after the discount, so callers pass the
 * value before it; otherwise the discount would be taken off twice. The products' purchase
 * prices are not in the shop, so this is a return on revenue, not on profit.
 */
export function campaignRoi({
  grossMinor,
  discountMinor,
  refundsMinor,
  costMinor,
}: Amounts) {
  const netRevenueMinor = grossMinor - refundsMinor - discountMinor;
  return {
    netRevenueMinor,
    // Without a cost there is nothing to compare with (and no division by zero).
    roiPercent: costMinor
      ? money(netRevenueMinor)
          .minus(costMinor)
          .div(costMinor)
          .mul(100)
          .toDecimalPlaces(1)
          .toNumber()
      : null,
  };
}

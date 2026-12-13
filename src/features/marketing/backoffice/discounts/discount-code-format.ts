import Decimal from "decimal.js";
import type { DiscountCode } from "./discount-code-client";

// Display rules from docs/ui-spec.md, S1.

function amount(value: number, currency: string) {
  return `${new Decimal(value).toFixed(2)} ${currency}`;
}

export function formatDiscount(
  code: Pick<DiscountCode, "type" | "value" | "currency">,
) {
  if (code.type === "percent") return `${new Decimal(code.value).toString()} %`;
  if (code.type === "fixed") return amount(code.value, code.currency);
  return "Free shipping";
}

export function formatMinOrder(
  code: Pick<DiscountCode, "minOrderTotal" | "currency">,
) {
  return code.minOrderTotal === null
    ? "None"
    : amount(code.minOrderTotal, code.currency);
}

/** YYYY-MM-DD in UTC. */
export function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString().slice(0, 10);
}

export function formatValidTo(validTo: string | null) {
  return validTo === null ? "No end date" : formatDate(validTo);
}

/** MAR-21: "Whole cart", or "Scope: 2 products, 1 category". */
export function formatScope(
  code: Pick<DiscountCode, "productIds" | "categoryIds">,
) {
  const products = code.productIds.length;
  const categories = code.categoryIds.length;
  if (products === 0 && categories === 0) return "Whole cart";
  const parts = [
    products > 0
      ? `${products} ${products === 1 ? "product" : "products"}`
      : null,
    categories > 0
      ? `${categories} ${categories === 1 ? "category" : "categories"}`
      : null,
  ].filter(Boolean);
  return `Scope: ${parts.join(", ")}`;
}

export function formatMaxUses(maxUses: number | null) {
  return maxUses === null ? "Unlimited" : String(maxUses);
}

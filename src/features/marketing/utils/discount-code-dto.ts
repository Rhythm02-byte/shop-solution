import type {
  DiscountCode,
  Promotion,
  PromotionCategory,
  PromotionProduct,
} from "@/generated/prisma/client";
import {
  promotionValue,
  toRuleType,
} from "../server/services/discount-rule-mapper";
import { fromMinor, toJson } from "./money";

export type DiscountCodeRecord = DiscountCode & {
  promotion: Promotion & {
    products: Pick<PromotionProduct, "productId">[];
    categories: Pick<PromotionCategory, "categoryId">[];
  };
  _count: { applications: number };
};

/** DiscountCode in src/features/marketing/api/openapi.yaml. */
export function toDiscountCodeDto(record: DiscountCodeRecord) {
  const { promotion } = record;
  return {
    id: record.id,
    code: record.code,
    type: toRuleType(promotion.type),
    value: toJson(promotionValue(promotion)),
    currency: promotion.currency ?? "EUR",
    validFrom: promotion.startsAt.toISOString(),
    validTo: promotion.endsAt?.toISOString() ?? null,
    minOrderTotal:
      record.minOrderTotalMinor == null
        ? null
        : toJson(fromMinor(record.minOrderTotalMinor)),
    maxUses: record.maxUses,
    maxUsesPerCustomer: record.maxUsesPerCustomer,
    uses: record._count.applications,
    active: record.active && promotion.active,
    campaignId: promotion.campaignId ?? null,
    productIds: promotion.products.map((p) => p.productId),
    categoryIds: promotion.categories.map((c) => c.categoryId),
  };
}

/** What every code read needs: its promotion with scope, and how often it was used. */
export const discountCodeInclude = {
  promotion: {
    include: {
      products: { select: { productId: true } },
      categories: { select: { categoryId: true } },
    },
  },
  _count: {
    select: {
      applications: {
        where: { reversedAt: null, order: { status: { not: "CANCELLED" } } },
      },
    },
  },
} as const;

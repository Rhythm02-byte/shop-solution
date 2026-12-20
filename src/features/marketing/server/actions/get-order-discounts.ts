import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { fail, invalidInput, ok } from "../../utils/http";
import { fromMinor, toJson } from "../../utils/money";
import { asManager } from "./api-handlers";

const orderIdSchema = z.string().trim().min(1).max(64);

/** Read the recorded code discount. Checkout owns the order and its allocations. */
export async function getOrderDiscounts(orderId: string) {
  const discount = await db.orderDiscount.findFirst({
    where: { orderId, codeId: { not: null } },
    orderBy: [
      { reversedAt: { sort: "asc", nulls: "first" } },
      { appliedAt: "desc" },
      { id: "asc" },
    ],
    select: {
      appliedMinor: true,
      shippingMinor: true,
      reversedAt: true,
      code: { select: { code: true } },
      allocations: { select: { orderLineId: true, amountMinor: true } },
      order: {
        select: {
          currency: true,
          status: true,
          lines: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              offerItem: { select: { productId: true, offerId: true } },
            },
          },
        },
      },
    },
  });
  if (!discount?.code) return null;

  const allocations = new Map(
    discount.allocations.map((allocation) => [
      allocation.orderLineId,
      allocation.amountMinor,
    ]),
  );
  // Old discounts may have saved only the cart amount. Do not invent allocations.
  const items =
    allocations.size === 0 && discount.appliedMinor > 0
      ? []
      : discount.order.lines.map((line) => ({
          productId: line.offerItem.productId,
          offerId: line.offerItem.offerId,
          discount: toJson(fromMinor(allocations.get(line.id) ?? 0)),
          fundedBy: "platform" as const,
        }));

  return {
    orderId,
    currency: discount.order.currency,
    status:
      discount.reversedAt || discount.order.status === "CANCELLED"
        ? "reversed"
        : "active",
    code: discount.code.code,
    discountTotal: toJson(fromMinor(discount.appliedMinor)),
    shippingDiscount: toJson(fromMinor(discount.shippingMinor)),
    items,
  };
}

export async function getOrderDiscountsHandler(
  request: Request,
  context: { params: Promise<{ orderId: string }> },
) {
  return asManager(request, "promotions:read", async () => {
    const input = orderIdSchema.safeParse((await context.params).orderId);
    if (!input.success) return invalidInput(input.error);
    const result = await getOrderDiscounts(input.data);
    return result
      ? ok(result)
      : fail(
          404,
          "order_discount_not_found",
          "No code discount for this order.",
        );
  });
}

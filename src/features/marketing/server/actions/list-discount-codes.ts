import "server-only";

import { db } from "@/server/db";
import {
  discountCodeFilterSchema,
  type DiscountCodeFilter,
} from "../../schemas/discount-code.schema";
import {
  discountCodeInclude,
  toDiscountCodeDto,
} from "../../utils/discount-code-dto";
import { invalidInput, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

/** Newest start first. active=false also lists codes whose promotion was switched off. */
export async function listDiscountCodes({
  active,
  campaignId,
  limit,
  offset,
}: Partial<DiscountCodeFilter>) {
  const records = await db.discountCode.findMany({
    where: {
      ...(campaignId === undefined ? {} : { promotion: { campaignId } }),
      ...(active === undefined
        ? {}
        : active
          ? {
              active: true,
              promotion: { active: true, ...(campaignId && { campaignId }) },
            }
          : { OR: [{ active: false }, { promotion: { active: false } }] }),
    },
    include: discountCodeInclude,
    skip: offset,
    take: limit,
    orderBy: [{ promotion: { startsAt: "desc" } }, { id: "desc" }],
  });
  return records.map(toDiscountCodeDto);
}

// GET /discounts/codes
export function listDiscountCodesHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = discountCodeFilterSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return invalidInput(input.error);
    return ok(await listDiscountCodes(input.data));
  });
}

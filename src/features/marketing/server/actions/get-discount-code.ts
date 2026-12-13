import "server-only";

import { db } from "@/server/db";
import { discountCodeIdSchema } from "../../schemas/discount-code.schema";
import {
  discountCodeInclude,
  toDiscountCodeDto,
} from "../../utils/discount-code-dto";
import { fail, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

export async function getDiscountCode(id: string) {
  const record = await db.discountCode.findUnique({
    where: { id },
    include: discountCodeInclude,
  });
  return record ? toDiscountCodeDto(record) : null;
}

// GET /discounts/codes/{id}
export function getDiscountCodeHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return asManager(request, "promotions:read", async () => {
    const id = discountCodeIdSchema.safeParse((await context.params).id);
    if (!id.success)
      return fail(400, "invalid_id", "The discount code ID is not valid.");
    const code = await getDiscountCode(id.data);
    return code
      ? ok(code)
      : fail(404, "code_not_found", "Discount code not found.");
  });
}

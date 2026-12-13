import "server-only";

import { db } from "@/server/db";
import { discountCodeIdSchema } from "../../schemas/discount-code.schema";
import { fail, ok } from "../../utils/http";
import { asManager } from "./api-handlers";
import { getDiscountCode } from "./get-discount-code";

/** Switches the code off (never deletes it: orders may point at it). Safe to repeat. */
export async function deactivateDiscountCode(id: string) {
  await db.discountCode.updateMany({
    where: { id },
    data: { active: false },
  });
  return getDiscountCode(id);
}

// POST /discounts/codes/{id}/deactivate
export function deactivateDiscountCodeHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return asManager(request, "promotions:write", async () => {
    const id = discountCodeIdSchema.safeParse((await context.params).id);
    if (!id.success)
      return fail(400, "invalid_id", "The discount code ID is not valid.");
    const code = await deactivateDiscountCode(id.data);
    return code
      ? ok(code)
      : fail(404, "code_not_found", "Discount code not found.");
  });
}

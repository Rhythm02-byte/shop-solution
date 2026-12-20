import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import {
  discountCodeCreateSchema,
  discountCodeIdSchema,
  discountCodeUpdateSchema,
  type UpdateDiscountCodeInput,
} from "../../schemas/discount-code.schema";
import {
  discountCodeInclude,
  toDiscountCodeDto,
} from "../../utils/discount-code-dto";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { toMinor } from "../../utils/money";
import { assertScopeExists, valueColumns } from "../services/promotion-service";
import { asManager } from "./api-handlers";

class SharedPromotionError extends Error {}

/** Validate the merged state, then update the code and its private promotion atomically. */
export async function updateDiscountCode(
  id: string,
  patch: UpdateDiscountCodeInput,
) {
  await assertScopeExists(patch.productIds, patch.categoryIds);
  return db.$transaction(
    async (tx) => {
      const record = await tx.discountCode.findUnique({
        where: { id },
        include: {
          ...discountCodeInclude,
          promotion: {
            include: {
              ...discountCodeInclude.promotion.include,
              codes: { select: { id: true }, take: 2 },
            },
          },
        },
      });
      if (!record) return null;
      const existing = toDiscountCodeDto(record);
      const merged = {
        code: existing.code,
        type: existing.type,
        value: existing.value,
        currency: existing.currency,
        validFrom: existing.validFrom,
        validTo: existing.validTo,
        maxUses: existing.maxUses,
        maxUsesPerCustomer: existing.maxUsesPerCustomer,
        minOrderTotal: existing.minOrderTotal,
        productIds: existing.productIds,
        categoryIds: existing.categoryIds,
        campaignId: existing.campaignId,
        ...patch,
      };
      const input = discountCodeCreateSchema.parse({
        ...merged,
        validTo: merged.validTo ?? undefined,
        maxUses: merged.maxUses ?? undefined,
        maxUsesPerCustomer: merged.maxUsesPerCustomer ?? undefined,
        minOrderTotal: merged.minOrderTotal ?? undefined,
        campaignId: merged.campaignId ?? undefined,
        value:
          patch.type === "free_shipping" && patch.value === undefined
            ? 0
            : merged.value,
      });
      const changesPromotion = [
        "type",
        "value",
        "validFrom",
        "validTo",
        "productIds",
        "categoryIds",
        "campaignId",
      ].some((key) => key in patch);
      if (
        changesPromotion &&
        (record.promotion.automatic || record.promotion.codes.length !== 1)
      ) {
        throw new SharedPromotionError();
      }
      const promotion: Prisma.PromotionUpdateWithoutCodesInput = {
        ...(patch.type !== undefined || patch.value !== undefined
          ? valueColumns(input.type, input.value)
          : {}),
        startsAt:
          patch.validFrom === undefined ? undefined : new Date(input.validFrom),
        endsAt:
          patch.validTo === undefined
            ? undefined
            : input.validTo
              ? new Date(input.validTo)
              : null,
        ...(patch.campaignId !== undefined
          ? {
              campaign: input.campaignId
                ? { connect: { id: input.campaignId } }
                : { disconnect: true },
            }
          : {}),
        ...(patch.productIds !== undefined
          ? {
              products: {
                deleteMany: {},
                create: patch.productIds.map((productId) => ({
                  product: { connect: { id: productId } },
                })),
              },
            }
          : {}),
        ...(patch.categoryIds !== undefined
          ? {
              categories: {
                deleteMany: {},
                create: patch.categoryIds.map((categoryId) => ({
                  category: { connect: { id: categoryId } },
                })),
              },
            }
          : {}),
      };
      const updated = await tx.discountCode.update({
        where: { id },
        data: {
          code: patch.code,
          maxUses: patch.maxUses,
          maxUsesPerCustomer: patch.maxUsesPerCustomer,
          minOrderTotalMinor:
            patch.minOrderTotal === undefined
              ? undefined
              : patch.minOrderTotal === null
                ? null
                : toMinor(patch.minOrderTotal),
          ...(changesPromotion ? { promotion: { update: promotion } } : {}),
        },
        include: discountCodeInclude,
      });
      return toDiscountCodeDto(updated);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

// PATCH /discounts/codes/{id}
export function updateDiscountCodeHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return asManager(request, "promotions:write", async () => {
    const id = discountCodeIdSchema.safeParse((await context.params).id);
    if (!id.success)
      return fail(400, "invalid_id", "The discount code ID is not valid.");
    const input = discountCodeUpdateSchema.safeParse(
      await readJsonBody(request),
    );
    if (!input.success) return invalidInput(input.error);
    try {
      const code = await updateDiscountCode(id.data, input.data);
      return code
        ? ok(code)
        : fail(404, "code_not_found", "Discount code not found.");
    } catch (error) {
      if (error instanceof SharedPromotionError)
        return fail(
          409,
          "shared_promotion",
          "This code shares a promotion; its discount rules cannot be edited here.",
        );
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002")
          return fail(
            409,
            "code_already_exists",
            "A discount code with this text already exists.",
          );
        if (error.code === "P2034")
          return fail(
            409,
            "concurrent_update",
            "The code changed. Please reload and try again.",
          );
        if (error.code === "P2025" && input.data.campaignId)
          return fail(400, "invalid_input", "Unknown campaign ID.", {
            campaignId: ["Unknown campaign ID."],
          });
      }
      throw error;
    }
  });
}

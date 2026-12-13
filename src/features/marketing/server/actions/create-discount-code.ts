import "server-only";

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import {
  discountCodeCreateSchema,
  type CreateDiscountCodeInput,
} from "../../schemas/discount-code.schema";
import {
  discountCodeInclude,
  toDiscountCodeDto,
} from "../../utils/discount-code-dto";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { toMinor } from "../../utils/money";
import { assertScopeExists, valueColumns } from "../services/promotion-service";
import { asManager } from "./api-handlers";

export class DiscountCodeExistsError extends Error {
  constructor() {
    super("A discount code with this text already exists.");
  }
}

// In the shared schema the discount, period and scope belong to a promotion. A code gets its own
// promotion with automatic = false, so it never applies without the code. Both are written at once.
export async function createDiscountCode(input: CreateDiscountCodeInput) {
  await assertScopeExists(input.productIds, input.categoryIds);
  try {
    const record = await db.discountCode.create({
      data: {
        code: input.code,
        maxUses: input.maxUses,
        maxUsesPerCustomer: input.maxUsesPerCustomer,
        minOrderTotalMinor:
          input.minOrderTotal === undefined
            ? undefined
            : toMinor(input.minOrderTotal),
        promotion: {
          create: {
            name: `Code ${input.code}`,
            ...valueColumns(input.type, input.value),
            automatic: false,
            ...(input.campaignId
              ? { campaign: { connect: { id: input.campaignId } } }
              : {}),
            startsAt: new Date(input.validFrom),
            endsAt: input.validTo ? new Date(input.validTo) : null,
            products: {
              create: (input.productIds ?? []).map((productId) => ({
                productId,
              })),
            },
            categories: {
              create: (input.categoryIds ?? []).map((categoryId) => ({
                categoryId,
              })),
            },
          },
        },
      },
      include: discountCodeInclude,
    });
    return toDiscountCodeDto(record);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new DiscountCodeExistsError();
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    )
      throw new z.ZodError([
        {
          code: "custom",
          path: ["campaignId"],
          message: "Unknown campaign ID.",
          input: input.campaignId,
        },
      ]);
    throw error;
  }
}

// POST /discounts/codes
export function createDiscountCodeHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = discountCodeCreateSchema.safeParse(
      await readJsonBody(request),
    );
    if (!input.success) return invalidInput(input.error);
    try {
      return ok(await createDiscountCode(input.data), 201);
    } catch (error) {
      if (error instanceof DiscountCodeExistsError)
        return fail(409, "code_already_exists", error.message);
      throw error;
    }
  });
}

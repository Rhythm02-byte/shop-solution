import "server-only";
import { db } from "@/server/db";
import {
  approveSellerSchema,
  sellerIdSchema,
} from "../../schemas/marketplace.schema";
import { requirePermission, type Actor } from "../access";
import { forbidden } from "../errors";
import { lower, toSellerAccount } from "../repositories/mappers";
import { assertPending } from "../services/rules";
import { sellerNotFound } from "../services/sellers";

export async function approveSeller(
  actor: Actor | null,
  inputSellerId: string,
  input: unknown = { classification: "external" },
) {
  const moderator = requirePermission(actor, "marketplace:verify-sellers");
  const sellerId = sellerIdSchema.parse(inputSellerId);
  const { classification } = approveSellerSchema.parse(input);
  const [approved] = await db.seller.updateManyAndReturn({
    where: {
      id: sellerId,
      status: "PENDING",
      ...(classification === "internal"
        ? { members: { none: { userId: moderator.userId } } }
        : {}),
    },
    data: {
      status: "ACTIVE",
      statusReason: null,
      classification: classification === "internal" ? "INTERNAL" : "EXTERNAL",
    },
  });
  if (approved) return toSellerAccount(approved);

  const seller = await db.seller.findUnique({
    where: { id: sellerId },
    select: { status: true },
  });
  if (!seller) throw sellerNotFound(sellerId);
  assertPending("Seller", sellerId, lower(seller.status));
  throw forbidden("You cannot approve a shop you belong to as internal.");
}

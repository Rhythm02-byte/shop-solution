import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { listCustomerOrderSummaries } from "@/features/storefront/server";
// import { verifyFailedPurchaseAttempt } from "./actions/verify-failed-purchase-attempt";
import { SupportError, supportNotFound } from "./support.error";
import {
  supportExternalIdSchema,
  type CreateSupportTicket,
} from "../schemas/support.schema";

const orderSchema = z.object({
  orderId: supportExternalIdSchema,
  customerId: supportExternalIdSchema,
  placedAt: z.iso.datetime({ offset: true }),
  items: z.array(
    z.object({
      productName: z.string(),
      offerItemId: z.string(),
    }),
  ),
  total: z.number(),
});

// CRM owns profile content; this read never provisions a customer or identity.
export async function confirmSupportCustomer(customerId: string) {
  return (
    (await db.customer.findUnique({
      where: { id: customerId },
      select: { id: true, displayName: true },
    })) ?? supportNotFound()
  );
}

// Callers authorize access to the customer before requesting their orders.
export async function listSupportOrders(customerId: string) {
  let orders: Awaited<ReturnType<typeof listCustomerOrderSummaries>>;
  try {
    orders = await listCustomerOrderSummaries(customerId);
  } catch {
    throw new SupportError(
      503,
      "DEPENDENCY_UNAVAILABLE",
      "Storefront is unavailable. Please try again later.",
    );
  }
  try {
    const data = z
      .array(orderSchema.extend({ customerId: z.literal(customerId) }))
      .parse(orders);
    if (new Set(data.map((order) => order.orderId)).size !== data.length)
      throw new Error("Duplicate order IDs");
    return data;
  } catch {
    throw new SupportError(
      502,
      "INVALID_UPSTREAM_RESPONSE",
      "Storefront returned an invalid response.",
    );
  }
}

export async function validateSupportContext(
  customerId: string,
  input: CreateSupportTicket,
) {
  await confirmSupportCustomer(customerId);
  if (input.kind === "failed_purchase") {
    // Restore the lookup when Storefront can verify failed attempts.
    // await verifyFailedPurchaseAttempt(customerId, input.attemptId);
    return;
  }
  const orders = await listSupportOrders(customerId);
  if (!orders.some((order) => order.orderId === input.orderId))
    supportNotFound();
}

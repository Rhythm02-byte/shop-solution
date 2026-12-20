import "server-only";

import { resolveShopCustomer } from "@/features/admin-identity/server";
import { db } from "@/server/db";
import { orderEventSchema } from "../../schemas/event.schema";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { attributeOrder } from "./attribute-order";
import { checkPublicRateLimit } from "./check-public-rate-limit";

// POST /events (checkout sends it from the browser with the customer's shared session).
// The saved order is authoritative: cancelled orders are excluded from reports and code usage.
export async function receiveOrderEventHandler(request: Request) {
  const limited = await checkPublicRateLimit(request, "event");
  if (limited) return limited;
  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch {
    body = null;
  }
  const event = orderEventSchema.safeParse(body);
  if (!event.success) {
    console.warn("[marketing] Invalid order event");
    return invalidInput(event.error);
  }
  const { type, data, id, source } = event.data;
  const customer = await resolveShopCustomer(request.headers);
  if (customer.kind === "unavailable")
    return fail(
      503,
      "identity_unavailable",
      "Could not check your login. Try again in a moment.",
    );
  // Guest preview orders are not persisted. Acknowledge them without creating receipts.
  if (customer.kind !== "authenticated" || !customer.customerId)
    return ok({ id }, 202);
  const { customerId } = customer;

  await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: data.orderId, customerId },
      select: { id: true },
    });
    if (!order) return;
    const receipt = await tx.marketingReceivedEvent.createMany({
      data: { source, eventId: id, type },
      skipDuplicates: true,
    });
    if (receipt.count && type === "order.placed")
      await attributeOrder(data.orderId, data.attributionToken, new Date(), tx);
  });
  return ok({ id }, 202);
}

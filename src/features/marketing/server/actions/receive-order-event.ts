import "server-only";

import { checkPublicRateLimit } from "./check-public-rate-limit";

import { db } from "@/server/db";
import { orderEventSchema } from "../../schemas/event.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { attributeOrder } from "./attribute-order";

// POST /events (public: checkout sends it from the browser).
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
  await db.$transaction(async (tx) => {
    const receipt = await tx.marketingReceivedEvent.createMany({
      data: { source, eventId: id, type },
      skipDuplicates: true,
    });
    if (receipt.count && type === "order.placed")
      await attributeOrder(data.orderId, data.attributionToken, new Date(), tx);
  });
  return ok({ id }, 202);
}

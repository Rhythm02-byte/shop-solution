import "server-only";

import { orderEventSchema } from "../../schemas/event.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { attributeOrder } from "./attribute-order";

// POST /events (public: checkout sends it from the browser).
// order.cancelled needs no work: reports read the order's current status.
export async function receiveOrderEventHandler(request: Request) {
  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch {
    body = null;
  }
  const event = orderEventSchema.safeParse(body);
  if (!event.success) return invalidInput(event.error);
  const { type, data, id } = event.data;
  if (type === "order.placed")
    await attributeOrder(data.orderId, data.attributionToken);
  return ok({ id }, 202);
}

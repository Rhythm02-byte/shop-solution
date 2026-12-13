import { z } from "zod";

// The CloudEvents 1.0 envelope Storefront sends. Only the order ID is used from the data:
// amounts and discounts are read from the saved order, never from this request.
export const orderEventSchema = z.object({
  specversion: z.literal("1.0"),
  type: z.enum(["order.placed", "order.cancelled"]),
  source: z.string().min(1).max(200),
  id: z.string().min(1).max(200),
  data: z.object({
    orderId: z.string().min(1).max(64),
    attributionToken: z.string().max(200).optional(),
  }),
});

export type OrderEvent = z.output<typeof orderEventSchema>;

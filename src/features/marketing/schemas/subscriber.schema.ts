import { z } from "zod";

// Query of GET /newsletter/subscribers and its CSV export.
export const subscriberFilterSchema = z.object({
  status: z
    .enum(["pending", "subscribed", "unsubscribed"])
    .optional()
    .catch(undefined),
  q: z.string().trim().max(254).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).default(0),
});

export type SubscriberFilter = z.output<typeof subscriberFilterSchema>;

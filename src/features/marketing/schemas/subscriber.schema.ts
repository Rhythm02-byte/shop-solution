import { z } from "zod";

// Query of GET /newsletter/subscribers and its CSV export.
export const subscriberFilterSchema = z.object({
  status: z
    .enum(["pending", "subscribed", "unsubscribed"])
    .optional()
    .catch(undefined),
  q: z.string().trim().max(254).optional(),
});

export type SubscriberFilter = z.output<typeof subscriberFilterSchema>;

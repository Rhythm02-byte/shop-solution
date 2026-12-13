import { z } from "zod";
import { pageQuery } from "../shared/list-pages";
import { apiRequest } from "../discounts/discount-code-client";

// Browser-side calls for S4 and S5 (contracts/marketing.yaml). Pages never touch Prisma.

export const subscriberStatuses = [
  "pending",
  "subscribed",
  "unsubscribed",
] as const;
export type SubscriberStatus = (typeof subscriberStatuses)[number];

export const subscriberSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  customerId: z.string().nullable(),
  status: z.enum(subscriberStatuses),
  createdAt: z.string(),
  consentAt: z.string().nullable(),
  unsubscribedAt: z.string().nullable(),
});

export type Subscriber = z.infer<typeof subscriberSchema>;
export type SubscriberSearch = { status: SubscriberStatus | "all"; q: string };

function query(
  { status, q }: SubscriberSearch,
  extra: Record<string, string> = {},
) {
  const params = new URLSearchParams(extra);
  if (status !== "all") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** One page of subscribers: asks for one more than it shows, so the page knows a next page exists. */
export function fetchSubscribers(search: SubscriberSearch, page = 1) {
  return apiRequest(
    `/newsletter/subscribers${query(search, pageQuery(page))}`,
    z.array(subscriberSchema),
  );
}

/** Address of the CSV download for the same status and search. */
export function exportUrl(search: SubscriberSearch) {
  return `/api/v1/marketing/newsletter/subscribers/export${query(search)}`;
}

export function subscribe(email: string) {
  return apiRequest(
    "/newsletter/subscribe",
    z.object({ status: z.enum(["pending", "subscribed"]) }),
    {
      method: "POST",
      body: JSON.stringify({ email, source: "newsletter_signup" }),
    },
  );
}

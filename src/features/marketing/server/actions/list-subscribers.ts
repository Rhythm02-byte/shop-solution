import "server-only";

import { db } from "@/server/db";
import {
  subscriberFilterSchema,
  type SubscriberFilter,
} from "../../schemas/subscriber.schema";
import { invalidInput, ok } from "../../utils/http";
import { subscribersToCsv } from "../../utils/subscriber-csv";
import { asManager } from "./api-handlers";

/** Newest first. Tokens stay on the server: they would let anyone unsubscribe a person. */
export async function listSubscribers({
  status,
  q,
  limit,
  offset,
}: Partial<SubscriberFilter>) {
  const records = await db.newsletterSubscriber.findMany({
    where: {
      status,
      OR: q
        ? [
            { email: { contains: q, mode: "insensitive" } },
            { customerId: { contains: q } },
          ]
        : undefined,
    },
    select: {
      id: true,
      email: true,
      customerId: true,
      unsubscribedAt: true,
      status: true,
      consentAt: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: offset,
    take: limit,
  });
  return records.map((r) => ({
    id: r.id,
    email: r.email,
    customerId: r.customerId ?? null,
    unsubscribedAt: r.unsubscribedAt?.toISOString() ?? null,
    status: r.status,
    consentAt: r.consentAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

const filterOf = (request: Request) =>
  subscriberFilterSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );

// GET /newsletter/subscribers
export function listSubscribersHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = filterOf(request);
    if (!input.success) return invalidInput(input.error);
    return ok(await listSubscribers(input.data));
  });
}

// GET /newsletter/subscribers/export
export function exportSubscribersHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = filterOf(request);
    if (!input.success) return invalidInput(input.error);
    return new Response(
      subscribersToCsv(
        await listSubscribers({ status: input.data.status, q: input.data.q }),
      ),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="subscribers.csv"',
          "Cache-Control": "no-store",
        },
      },
    );
  });
}

import "server-only";

import { db } from "@/server/db";
import {
  outboxQuerySchema,
  type OutboxQuery,
} from "../../schemas/newsletter.schema";
import { invalidInput, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

// Marketing's emails are stored, not sent, so the outbox is where a manager (or a demo) reads
// them, e.g. the confirm link of a new subscriber. Newest first.
export async function listOutboxEmails({ limit }: OutboxQuery) {
  const records = await db.marketingOutboxEmail.findMany({
    orderBy: [{ sentAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  return records.map((record) => ({
    id: record.id,
    kind: record.kind,
    to: record.to,
    subject: record.subject,
    body: record.body,
    htmlBody: record.htmlBody,
    subscriberId: record.subscriberId,
    sentAt: record.sentAt.toISOString(),
  }));
}

// GET /newsletter/outbox (promotions:read: Marketing has no separate newsletter permission yet)
export function listOutboxEmailsHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = outboxQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return invalidInput(input.error);
    return ok(await listOutboxEmails(input.data));
  });
}

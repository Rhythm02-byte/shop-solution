import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { fail, invalidInput, ok } from "../../utils/http";
import { asManager } from "./api-handlers";

const PAGE = 20;
const querySchema = z.object({
  kind: z.enum(["confirmation", "campaign"]).optional(),
  campaignId: z.string().max(64).optional(),
  q: z.string().trim().max(254).optional(),
  cursor: z.string().max(64).optional(),
});
const include = { campaign: { select: { name: true } } } as const;

type IdContext = { params: Promise<{ id: string }> };

function summary(r: {
  id: string;
  kind: string;
  to: string;
  subject: string;
  campaignId: string | null;
  campaign: { name: string } | null;
  sentAt: Date;
  openedAt: Date | null;
}) {
  return {
    id: r.id,
    kind: r.kind,
    to: r.to,
    subject: r.subject,
    campaignId: r.campaignId,
    campaignName: r.campaign?.name ?? null,
    sentAt: r.sentAt.toISOString(),
    openedAt: r.openedAt?.toISOString() ?? null,
  };
}

export async function getOutboxEmail(id: string) {
  const record = await db.marketingOutboxEmail.findUnique({
    where: { id },
    include,
  });
  return record
    ? { ...summary(record), body: record.body, htmlBody: record.htmlBody }
    : null;
}

// GET /outbox?kind=&campaignId=&q=&cursor=
export function listOutboxHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = querySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return invalidInput(input.error);
    const { kind, campaignId, q, cursor } = input.data;
    const records = await db.marketingOutboxEmail.findMany({
      where: {
        kind,
        campaignId,
        to: q ? { contains: q, mode: "insensitive" } : undefined,
      },
      include,
      orderBy: [{ sentAt: "desc" }, { id: "desc" }],
      take: PAGE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const items = records.slice(0, PAGE);
    return ok({
      items: items.map(summary),
      nextCursor: records.length > PAGE ? items[PAGE - 1].id : null,
    });
  });
}

const notFound = () => fail(404, "not_found", "Email not found.");

// GET /outbox/{id}
export function getOutboxEmailHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:read", async () => {
    const email = await getOutboxEmail((await context.params).id);
    return email ? ok(email) : notFound();
  });
}

// POST /outbox/{id}/open: stands in for the reader opening it, since nothing is really sent.
export function openOutboxEmailHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const { id } = await context.params;
    await db.marketingOutboxEmail.updateMany({
      where: { id, openedAt: null },
      data: { openedAt: new Date() },
    });
    const email = await getOutboxEmail(id);
    return email ? ok(email) : notFound();
  });
}

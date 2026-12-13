import "server-only";

import { db } from "@/server/db";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Credits a saved order to at most one campaign: a campaign's discount code wins over a clicked
 * link, and a link counts for 7 days. Orders older than a day are ignored, so nobody can credit
 * old orders by posting events later. Repeating the call changes nothing.
 */
export async function attributeOrder(
  orderId: string,
  token: string | undefined,
  now = new Date(),
) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { placedAt: true },
  });
  if (!order || now.getTime() - order.placedAt.getTime() > DAY) return null;

  const discount = await db.orderDiscount.findFirst({
    where: {
      orderId,
      reversedAt: null,
      codeId: { not: null },
      promotion: { campaignId: { not: null } },
    },
    select: { promotion: { select: { campaignId: true } } },
  });
  let campaignId = discount?.promotion.campaignId ?? null;
  const source = campaignId ? ("code" as const) : ("link" as const);

  if (!campaignId && token) {
    const click = await db.marketingCampaignClick.findUnique({
      where: { token },
    });
    const age = click
      ? order.placedAt.getTime() - click.createdAt.getTime()
      : -1;
    if (click && age >= 0 && age <= 7 * DAY) campaignId = click.campaignId;
  }
  if (!campaignId) return null;

  await db.marketingAttribution.upsert({
    where: { orderId },
    create: { orderId, campaignId, source },
    update: {},
  });
  return { campaignId, source };
}

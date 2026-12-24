import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

type SeedOrder = {
  campaign: "winter" | "spring" | null;
  items: number;
  discount?: number;
  status?: "PLACED" | "CANCELLED" | "COMPLETED";
  payments: ("PENDING" | "CONFIRMED" | "FAILED")[];
  invoice?: boolean;
  refunds?: number[];
  daysAgo?: number;
  currency?: string;
  code?: boolean;
};

const SHIPPING = 490;

// One order for every case that can make a report wrong. Amounts are cents.
const ORDERS: SeedOrder[] = [
  // Paid, invoiced, with a discount code.
  {
    campaign: "winter",
    items: 10000,
    discount: 1000,
    payments: ["CONFIRMED"],
    invoice: true,
    code: true,
  },
  // Placed, Accounting has not approved the payment yet: no invoice.
  { campaign: "winter", items: 5990, payments: ["PENDING"], daysAgo: 3 },
  // Refunded in two parts.
  {
    campaign: "winter",
    items: 8000,
    payments: ["CONFIRMED"],
    invoice: true,
    refunds: [1500, 500],
    status: "COMPLETED",
    daysAgo: 10,
  },
  // Paid, then cancelled and refunded: neither its revenue nor its refund may count.
  {
    campaign: "winter",
    items: 7000,
    discount: 700,
    payments: ["CONFIRMED"],
    invoice: true,
    refunds: [6790],
    status: "CANCELLED",
    code: true,
  },
  // Accounting rejected the payment: the shop never got this money.
  { campaign: "winter", items: 30000, payments: ["FAILED"] },
  // First payment rejected, second one confirmed: counts once.
  {
    campaign: "spring",
    items: 2000,
    payments: ["FAILED", "CONFIRMED"],
    invoice: true,
    daysAgo: 1,
  },
  // Older than the 30 days of the KPI, but part of the campaign's report.
  {
    campaign: "spring",
    items: 4000,
    payments: ["CONFIRMED"],
    invoice: true,
    daysAgo: 40,
  },
  // Not EUR.
  { campaign: "spring", items: 9900, payments: ["CONFIRMED"], currency: "USD" },
  // Not credited to a campaign.
  { campaign: null, items: 12345, payments: ["CONFIRMED"], invoice: true },
];

/** Adds orders, invoices, refunds, emails and clicks to a DISPOSABLE database. */
export async function seedReportData(db: PrismaClient, now = new Date()) {
  const run = randomUUID().slice(0, 8);
  const id = (name: string) => `report-${name}-${run}`;
  const day = 24 * 60 * 60 * 1000;
  const campaigns = {
    winter: { id: id("winter"), name: "Winter sale", costMinor: 5000 },
    spring: { id: id("spring"), name: "Spring preview", costMinor: 12000 },
    summer: { id: id("summer"), name: "Summer draft", costMinor: null },
  };
  const orderIds = ORDERS.map((_, index) => id(`order${index + 1}`));
  const codePromotion = id("promotion");

  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id: id("user"),
        name: "Report seed",
        email: `${id("user")}@example.com`,
      },
    });
    await tx.customer.create({
      data: { id: id("customer"), userId: id("user") },
    });
    await tx.shippingMethod.create({
      data: {
        id: id("shipping"),
        carrierCode: "TEST",
        name: "Report seed",
        minDeliveryDays: 1,
        maxDeliveryDays: 2,
        priceMinor: SHIPPING,
        currency: "EUR",
      },
    });
    for (const [key, campaign] of Object.entries(campaigns)) {
      const sent = key !== "summer";
      await tx.campaign.create({
        data: {
          id: campaign.id,
          name: campaign.name,
          startsAt: now,
          marketing: {
            create: {
              subject: campaign.name,
              body: "Shop with us.",
              costMinor: campaign.costMinor,
              status: sent ? "sent" : "draft",
              sentAt: sent ? now : null,
            },
          },
        },
      });
    }
    await tx.promotion.create({
      data: {
        id: codePromotion,
        campaignId: campaigns.winter.id,
        name: "Report seed",
        type: "PERCENT",
        percentBasisPoints: 1000,
        automatic: false,
        startsAt: new Date(now.getTime() - 60 * day),
        codes: {
          create: {
            id: id("code"),
            code: id("code").toUpperCase(),
            maxUses: 1,
          },
        },
      },
    });
    for (let n = 1; n <= 4; n++) {
      const subscriberId = id(`subscriber${n}`);
      await tx.newsletterSubscriber.create({
        data: {
          id: subscriberId,
          email: `${subscriberId}@example.com`,
          token: subscriberId,
          status: n === 4 ? "unsubscribed" : "subscribed",
          emails: {
            create: {
              kind: "campaign",
              to: `${subscriberId}@example.com`,
              subject: "Winter sale",
              body: "Shop with us.",
              campaignId: campaigns.winter.id,
              openedAt: n <= 2 ? now : null,
            },
          },
        },
      });
    }
    await tx.marketingCampaignClick.createMany({
      data: [1, 1, 2, null].map((n, index) => ({
        token: id(`click${index}`),
        campaignId: campaigns.winter.id,
        subscriberId: n === null ? null : id(`subscriber${n}`),
      })),
    });
    for (const [index, seed] of ORDERS.entries()) {
      const orderId = orderIds[index];
      const discount = seed.discount ?? 0;
      const total = seed.items - discount + SHIPPING;
      const currency = seed.currency ?? "EUR";
      const placedAt = new Date(
        now.getTime() - (seed.daysAgo ?? 0) * day - 1000,
      );
      await tx.cart.create({
        data: { id: `${orderId}-cart`, customerId: id("customer"), currency },
      });
      await tx.order.create({
        data: {
          id: orderId,
          cartId: `${orderId}-cart`,
          customerId: id("customer"),
          shippingMethodId: id("shipping"),
          status: seed.status ?? "PLACED",
          currency,
          itemsSubtotalMinor: seed.items,
          shippingMinor: SHIPPING,
          discountTotalMinor: discount,
          taxTotalMinor: 0,
          grandTotalMinor: total,
          placedAt,
        },
      });
      for (const [n, status] of seed.payments.entries())
        await tx.payment.create({
          data: {
            orderId,
            operationKey: `${orderId}-payment${n}`,
            provider: "test",
            status,
            amountMinor: total,
            refunds:
              status === "CONFIRMED" && seed.refunds
                ? {
                    create: seed.refunds.map((amountMinor, r) => ({
                      amountMinor,
                      operationKey: `${orderId}-refund${r}`,
                      providerReference: `${orderId}-refund${r}`,
                    })),
                  }
                : undefined,
          },
        });
      if (seed.invoice)
        await tx.invoice.create({
          data: {
            orderId,
            number: `INV-${orderId}`,
            currency,
            netMinor: total,
            taxMinor: 0,
            grossMinor: total,
          },
        });
      if (seed.code)
        await tx.orderDiscount.create({
          data: {
            orderId,
            promotionId: codePromotion,
            codeId: id("code"),
            label: "Report seed",
            appliedMinor: discount,
            appliedAt: placedAt,
          },
        });
      if (seed.campaign)
        await tx.marketingAttribution.create({
          data: {
            orderId,
            campaignId: campaigns[seed.campaign].id,
            source: seed.code ? "code" : "link",
          },
        });
    }
  });

  return {
    campaigns,
    async remove() {
      const orders = { orderId: { in: orderIds } };
      await db.$transaction([
        db.marketingAttribution.deleteMany({ where: orders }),
        db.orderDiscount.deleteMany({ where: orders }),
        db.invoice.deleteMany({ where: orders }),
        db.refund.deleteMany({ where: { payment: orders } }),
        db.payment.deleteMany({ where: orders }),
        db.order.deleteMany({ where: { id: { in: orderIds } } }),
        db.cart.deleteMany({ where: { customerId: id("customer") } }),
        db.discountCode.deleteMany({ where: { id: id("code") } }),
        db.promotion.deleteMany({ where: { id: codePromotion } }),
        db.marketingOutboxEmail.deleteMany({
          where: { campaignId: campaigns.winter.id },
        }),
        db.newsletterSubscriber.deleteMany({
          where: { id: { in: [1, 2, 3, 4].map((n) => id(`subscriber${n}`)) } },
        }),
        db.campaign.deleteMany({
          where: { id: { in: Object.values(campaigns).map((c) => c.id) } },
        }),
        db.shippingMethod.deleteMany({ where: { id: id("shipping") } }),
        db.customer.deleteMany({ where: { id: id("customer") } }),
        db.user.deleteMany({ where: { id: id("user") } }),
      ]);
    },
  };
}

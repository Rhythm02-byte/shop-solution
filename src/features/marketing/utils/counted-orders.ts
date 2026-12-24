import type { Prisma } from "@/generated/prisma/client";

/**
 * The orders every Marketing number is made of (reports, ROI, KPIs), so the screens agree.
 * An order stays PLACED when Accounting rejects its payment, so the payment is checked too: an
 * order counts while a payment is waiting or confirmed. Orders without a payment row also count.
 */
export const countedOrders = {
  status: { not: "CANCELLED" },
  currency: "EUR",
  OR: [
    { payments: { none: {} } },
    { payments: { some: { status: { in: ["PENDING", "CONFIRMED"] } } } },
  ],
} satisfies Prisma.OrderWhereInput;

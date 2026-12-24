import type { Prisma } from "@/generated/prisma/client";

/** The orders every Marketing number is made of (reports, ROI, KPIs), so the screens agree. */
export const countedOrders = {
  status: { not: "CANCELLED" },
  currency: "EUR",
} satisfies Prisma.OrderWhereInput;

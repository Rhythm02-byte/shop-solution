import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({
  orderDiscount: { findFirst: vi.fn(), count: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { getOrderDiscountsHandler } from "../server/actions/get-order-discounts";
import { countActiveRedemptions } from "../server/repositories/redemption-repository";
import type { Prisma } from "@/generated/prisma/client";

const row = {
  code: { code: "SPRING10" },
  appliedMinor: 599,
  shippingMinor: 0,
  reversedAt: null,
  allocations: [{ orderLineId: "line-1", amountMinor: 599 }],
  order: {
    currency: "EUR",
    status: "PLACED",
    lines: [
      { id: "line-1", offerItem: { productId: "p-1", offerId: "offer-1" } },
      { id: "line-2", offerItem: { productId: "p-2", offerId: "offer-2" } },
    ],
  },
};

const get = () =>
  getOrderDiscountsHandler(
    new Request("http://localhost/api/v1/marketing/orders/o1/discounts"),
    {
      params: Promise.resolve({ orderId: "o1" }),
    },
  );

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ ok: true });
  db.orderDiscount.findFirst.mockResolvedValue(row);
});

describe("order discount breakdown (MAR-25)", () => {
  it.each([401, 403, 503])(
    "rejects unauthorized access (%i) before reading order data",
    async (status) => {
      session.mockResolvedValue({ ok: false, status });
      expect((await get()).status).toBe(status);
      expect(db.orderDiscount.findFirst).not.toHaveBeenCalled();
    },
  );

  it("returns saved line allocations in decimals, including undiscounted lines", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({
      orderId: "o1",
      currency: "EUR",
      status: "active",
      code: "SPRING10",
      discountTotal: 5.99,
      shippingDiscount: 0,
      items: [
        {
          productId: "p-1",
          offerId: "offer-1",
          discount: 5.99,
          fundedBy: "platform",
        },
        {
          productId: "p-2",
          offerId: "offer-2",
          discount: 0,
          fundedBy: "platform",
        },
      ],
    });
  });
  it("retains allocations and marks cancelled orders reversed", async () => {
    db.orderDiscount.findFirst.mockResolvedValue({
      ...row,
      order: { ...row.order, status: "CANCELLED" },
    });
    expect((await (await get()).json()).data).toMatchObject({
      status: "reversed",
      discountTotal: 5.99,
    });
  });
  it("keeps historical totals when allocations were not recorded", async () => {
    db.orderDiscount.findFirst.mockResolvedValue({ ...row, allocations: [] });
    expect((await (await get()).json()).data).toMatchObject({
      items: [],
      discountTotal: 5.99,
    });
  });
  it("returns shipping separately and answers 404 for orders without a code", async () => {
    db.orderDiscount.findFirst.mockResolvedValue({
      ...row,
      appliedMinor: 0,
      shippingMinor: 490,
      allocations: [],
    });
    expect((await (await get()).json()).data).toMatchObject({
      discountTotal: 0,
      shippingDiscount: 4.9,
    });
    db.orderDiscount.findFirst.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
  });
});

describe("cancelled orders (MAR-27)", () => {
  it("counts only unreversed discounts on non-cancelled orders for both usage limits", async () => {
    db.orderDiscount.count.mockResolvedValue(1);
    await countActiveRedemptions(db as unknown as Prisma.TransactionClient, {
      codeId: "c1",
      customerId: "buyer1",
    });
    expect(db.orderDiscount.count).toHaveBeenCalledWith({
      where: {
        codeId: "c1",
        reversedAt: null,
        order: { status: { not: "CANCELLED" }, customerId: "buyer1" },
      },
    });
    await countActiveRedemptions(db as unknown as Prisma.TransactionClient, {
      codeId: "c1",
    });
    expect(db.orderDiscount.count).toHaveBeenLastCalledWith({
      where: {
        codeId: "c1",
        reversedAt: null,
        order: { status: { not: "CANCELLED" } },
      },
    });
  });
});

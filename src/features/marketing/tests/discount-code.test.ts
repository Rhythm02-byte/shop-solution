import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({
  discountCode: {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
  },
  product: { findMany: vi.fn() },
  category: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/server/db", () => ({ db }));

import { Prisma } from "@/generated/prisma/client";
import { discountCodeCreateSchema } from "../schemas/discount-code.schema";
import { createDiscountCodeHandler } from "../server/actions/create-discount-code";
import { deactivateDiscountCodeHandler } from "../server/actions/deactivate-discount-code";
import { updateDiscountCodeHandler } from "../server/actions/update-discount-code";
import { listDiscountCodesHandler } from "../server/actions/list-discount-codes";

const url = "http://localhost/api/v1/marketing/discounts/codes";
const post = (body: unknown) =>
  new Request(url, { method: "POST", body: JSON.stringify(body) });
const valid = { code: " welcome10 ", type: "percent", value: 10 };

const record = {
  id: "c1",
  code: "WELCOME10",
  active: true,
  maxUses: 100,
  maxUsesPerCustomer: null,
  minOrderTotalMinor: 2000,
  _count: { applications: 3 },
  promotion: {
    type: "PERCENT",
    percentBasisPoints: 1000,
    fixedMinor: null,
    active: true,
    startsAt: new Date("2026-12-01T00:00:00Z"),
    endsAt: null,
    products: [],
    categories: [],
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((work) => work(db));
  session.mockResolvedValue({ ok: true });
});

describe("discount code input", () => {
  it("stores the code trimmed and in capitals", () => {
    expect(discountCodeCreateSchema.parse(valid).code).toBe("WELCOME10");
  });

  it.each([
    [{ ...valid, code: "ab" }, "code"],
    [{ ...valid, value: 101 }, "value"],
    [{ ...valid, type: "fixed", value: 0 }, "value"],
    [{ ...valid, type: "free_shipping" }, "value"],
    [{ ...valid, value: undefined }, "value"],
    [{ ...valid, maxUses: 1, maxUsesPerCustomer: 2 }, "maxUsesPerCustomer"],
    [
      {
        ...valid,
        validFrom: "2026-12-02T00:00:00Z",
        validTo: "2026-12-01T00:00:00Z",
      },
      "validTo",
    ],
  ])("rejects %o at %s", (input, field) => {
    const result = discountCodeCreateSchema.safeParse(input);
    expect(result.error?.issues.map((i) => i.path[0])).toContain(field);
  });
});

describe("discount code routes", () => {
  it("creates a free shipping code with no amount and a non-automatic promotion", async () => {
    db.discountCode.create.mockResolvedValue({
      ...record,
      promotion: {
        ...record.promotion,
        type: "FREE_SHIPPING",
        percentBasisPoints: null,
      },
    });
    const response = await createDiscountCodeHandler(
      post({ code: "FREE-SHIP", type: "free_shipping" }),
    );
    expect(response.status).toBe(201);
    expect(
      db.discountCode.create.mock.calls[0][0].data.promotion.create,
    ).toMatchObject({
      type: "FREE_SHIPPING",
      automatic: false,
      fixedMinor: null,
      percentBasisPoints: null,
    });
    expect((await response.json()).data).toMatchObject({
      type: "free_shipping",
      value: 0,
    });
  });
  it("creates the code with its own non-automatic promotion", async () => {
    db.discountCode.create.mockResolvedValue(record);
    const response = await createDiscountCodeHandler(post(valid));
    expect(response.status).toBe(201);
    const { data } = db.discountCode.create.mock.calls[0][0];
    expect(data.code).toBe("WELCOME10");
    expect(data.promotion.create).toMatchObject({
      automatic: false,
      percentBasisPoints: 1000,
    });
    expect((await response.json()).data).toMatchObject({
      value: 10,
      minOrderTotal: 20,
      uses: 3,
    });
  });

  it("answers 409 when the code already exists", async () => {
    db.discountCode.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "7",
      }),
    );
    const response = await createDiscountCodeHandler(post(valid));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("code_already_exists");
  });

  it.each([401, 403])("writes nothing on %i", async (status) => {
    session.mockResolvedValue({ ok: false, status });
    expect((await createDiscountCodeHandler(post(valid))).status).toBe(status);
    expect(db.discountCode.create).not.toHaveBeenCalled();
  });

  it("asks for read permission to list and write permission to change", async () => {
    db.discountCode.findMany.mockResolvedValue([record]);
    await listDiscountCodesHandler(new Request(url));
    await createDiscountCodeHandler(post({}));
    expect(session.mock.calls.map((call) => call[1])).toEqual([
      "promotions:read",
      "promotions:write",
    ]);
  });

  it("deactivates, and answers 404 for an unknown id", async () => {
    const context = { params: Promise.resolve({ id: "c1" }) };
    db.discountCode.findUnique.mockResolvedValue({ ...record, active: false });
    const done = await deactivateDiscountCodeHandler(post({}), context);
    expect((await done.json()).data.active).toBe(false);
    expect(db.discountCode.updateMany).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { active: false },
    });
    db.discountCode.findUnique.mockResolvedValue(null);
    expect(
      (await deactivateDiscountCodeHandler(post({}), context)).status,
    ).toBe(404);
  });
});

describe("discount code edits", () => {
  const context = { params: Promise.resolve({ id: "c1" }) };
  const patch = (body: unknown) =>
    new Request(url + "/c1", { method: "PATCH", body: JSON.stringify(body) });
  const editable = {
    ...record,
    promotion: {
      ...record.promotion,
      automatic: false,
      codes: [{ id: "c1" }],
      campaignId: "campaign-1",
    },
  };

  beforeEach(() => {
    db.discountCode.findUnique.mockResolvedValue(editable);
    db.discountCode.update.mockResolvedValue(editable);
  });

  it("normalizes the code and updates the amount and nullable limits in a single transaction", async () => {
    const response = await updateDiscountCodeHandler(
      patch({
        code: " revised ",
        value: 15,
        maxUses: null,
        minOrderTotal: null,
        campaignId: null,
      }),
      context,
    );
    expect(response.status).toBe(200);
    expect(db.discountCode.update.mock.calls[0][0].data).toMatchObject({
      code: "REVISED",
      maxUses: null,
      minOrderTotalMinor: null,
      promotion: {
        update: { percentBasisPoints: 1500, campaign: { disconnect: true } },
      },
    });
  });
  it("checks a patch against all existing fields before writing", async () => {
    const response = await updateDiscountCodeHandler(
      patch({ maxUsesPerCustomer: 101 }),
      context,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { fieldErrors: { maxUsesPerCustomer: expect.any(Array) } },
    });
    expect(db.discountCode.update).not.toHaveBeenCalled();
  });
  it("allows switching to free shipping without a monetary value", async () => {
    expect(
      (
        await updateDiscountCodeHandler(
          patch({ type: "free_shipping" }),
          context,
        )
      ).status,
    ).toBe(200);
    expect(
      db.discountCode.update.mock.calls[0][0].data.promotion.update,
    ).toMatchObject({
      type: "FREE_SHIPPING",
      fixedMinor: null,
      percentBasisPoints: null,
    });
  });
  it("leaves a shared promotion untouched", async () => {
    db.discountCode.findUnique.mockResolvedValue({
      ...editable,
      promotion: { ...editable.promotion, codes: [{ id: "c1" }, { id: "c2" }] },
    });
    expect(
      (await updateDiscountCodeHandler(patch({ value: 15 }), context)).status,
    ).toBe(409);
    expect(db.discountCode.update).not.toHaveBeenCalled();
  });
  it("does not allow a customer to edit a discount code", async () => {
    session.mockResolvedValue({ ok: false, status: 403 });
    expect(
      (await updateDiscountCodeHandler(patch({ value: 15 }), context)).status,
    ).toBe(403);
    expect(db.discountCode.findUnique).not.toHaveBeenCalled();
  });
  it("returns 404 for an unknown code and 409 for a duplicate code", async () => {
    db.discountCode.findUnique.mockResolvedValueOnce(null);
    expect(
      (await updateDiscountCodeHandler(patch({ value: 15 }), context)).status,
    ).toBe(404);
    db.discountCode.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "7",
      }),
    );
    expect(
      (await updateDiscountCodeHandler(patch({ code: "REVISED" }), context))
        .status,
    ).toBe(409);
  });
});

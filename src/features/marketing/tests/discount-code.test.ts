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
  },
  product: { findMany: vi.fn() },
  category: { findMany: vi.fn() },
}));
vi.mock("@/server/db", () => ({ db }));

import { Prisma } from "@/generated/prisma/client";
import { discountCodeCreateSchema } from "../schemas/discount-code.schema";
import { createDiscountCodeHandler } from "../server/actions/create-discount-code";
import { deactivateDiscountCodeHandler } from "../server/actions/deactivate-discount-code";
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
    [{ ...valid, type: "free_shipping" }, "type"],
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

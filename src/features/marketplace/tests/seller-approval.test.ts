import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  registerSellerSchema,
  updateSellerSchema,
} from "../schemas/marketplace.schema";
import { effectiveCommissionBasisPoints } from "../utils/effective-commission";

const { readActor, updateManyAndReturn, findUnique } = vi.hoisted(() => ({
  readActor: vi.fn(),
  updateManyAndReturn: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/server/db", () => ({
  db: { seller: { updateManyAndReturn, findUnique } },
}));
vi.mock("../server/access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../server/access")>()),
  readActor,
}));

import { marketplaceRoutes } from "../server/api-handlers";

const sellerId = "shop-1";
const moderator = {
  userId: "moderator-1",
  permissions: new Set(["marketplace:verify-sellers"]),
};
const shop = {
  displayName: "Example Shop",
  legalName: "Example Shop GmbH",
  contactEmail: "shop@example.test",
  address: {
    street: "Shop Street 1",
    postalCode: "10115",
    city: "Berlin",
    country: "DE",
  },
};

function approve(body?: string) {
  return marketplaceRoutes.approveSeller.POST(
    new Request(
      `http://localhost/api/v1/marketplace/sellers/${sellerId}/approve`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      },
    ),
    { params: Promise.resolve({ sellerId }) },
  );
}

describe("seller approval", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    readActor.mockResolvedValue(moderator);
    updateManyAndReturn.mockImplementation(async ({ data }) => [
      {
        id: sellerId,
        ...shop,
        ...shop.address,
        ...data,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        commissionBasisPoints: 1234,
      },
    ]);
  });

  it.each([
    ['{"classification":"internal"}', "internal", "INTERNAL", 0],
    ['{"classification":"external"}', "external", "EXTERNAL", 1234],
    [undefined, "external", "EXTERNAL", 1234],
    ["", "external", "EXTERNAL", 1234],
  ])(
    "approves %j with a single pending-only write",
    async (body, wire, db, rate) => {
      const response = await approve(body);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        data: {
          status: "active",
          classification: wire,
          commissionBasisPoints: 1234,
          effectiveCommissionBasisPoints: rate,
        },
      });
      expect(updateManyAndReturn).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: sellerId,
          status: "PENDING",
          ...(db === "INTERNAL"
            ? { members: { none: { userId: moderator.userId } } }
            : {}),
        },
        data: { status: "ACTIVE", statusReason: null, classification: db },
      });
    },
  );

  it.each([
    ["no session", null, 401],
    [
      "seller session",
      { userId: "seller-1", permissions: new Set(["marketplace:sell"]) },
      403,
    ],
  ])("rejects approval with %s", async (_label, actor, status) => {
    readActor.mockResolvedValue(actor);
    expect((await approve('{"classification":"internal"}')).status).toBe(
      status,
    );
    expect(updateManyAndReturn).not.toHaveBeenCalled();
  });

  it.each([
    "{",
    "{}",
    "null",
    "[]",
    '{"classification":"INTERNAL"}',
    '{"classification":"partner"}',
    '{"classification":0}',
    '{"classification":"internal","commissionBasisPoints":0}',
  ])("rejects an invalid approval body %j", async (body) => {
    expect((await approve(body)).status).toBe(400);
    expect(updateManyAndReturn).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "PENDING" }, 403, "FORBIDDEN"],
    [{ status: "ACTIVE" }, 409, "INVALID_STATUS_CHANGE"],
    [{ status: "TERMINATED" }, 409, "INVALID_STATUS_CHANGE"],
    [null, 404, "SELLER_NOT_FOUND"],
  ])(
    "reports a refused write for a shop with state %j",
    async (seller, status, code) => {
      updateManyAndReturn.mockResolvedValue([]);
      findUnique.mockResolvedValue(seller);
      const response = await approve('{"classification":"internal"}');
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code } });
    },
  );
});

describe("seller commission and self-service fields", () => {
  it.each([
    ["INTERNAL", 10000, 0],
    ["EXTERNAL", 1234, 1234],
    ["EXTERNAL", 0, 0],
    ["EXTERNAL", 10000, 10000],
  ] as const)(
    "uses the effective rate for %s at %i basis points",
    (classification, configured, effective) => {
      expect(
        effectiveCommissionBasisPoints({
          classification,
          commissionBasisPoints: configured,
        }),
      ).toBe(effective);
    },
  );

  it.each([
    { classification: "internal" },
    { commissionBasisPoints: 0 },
    { effectiveCommissionBasisPoints: 0 },
  ])("rejects seller-supplied fields %j", (extra) => {
    expect(registerSellerSchema.safeParse({ ...shop, ...extra }).success).toBe(
      false,
    );
    expect(
      updateSellerSchema.safeParse({ displayName: shop.displayName, ...extra })
        .success,
    ).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import type { CommissionLine } from "../types/commission";
import { sellerPayouts, toCommissionLine } from "../utils/commission";
import {
  commissionOfMinor,
  computeInvoice,
  type OrderForInvoice,
  type OrderLineForInvoice,
} from "../utils/invoice-calculation";

// Marketplace commission (contract 2.3.0): line total incl. VAT after its discount x the
// seller's effective rate (basis points) / 10000, rounded half up; payout = sales - commission.
// Expected cents from .claude/skills/accounting-tests/scripts/expected.py, never from floats:
//   share 5391 1000 10000 -> 539   share 500 1000 10000 -> 50   share 1005 1250 10000 -> 126
//   share 200 1250 10000 -> 25     share 999 10000 10000 -> 999 percent 1005 10 -> 101

const EXTERNAL = { sellerId: "sel-ext", commissionBasisPoints: 1_000 };
const INTERNAL = { sellerId: "sel-int", commissionBasisPoints: 0 };

function line(
  overrides: Partial<OrderLineForInvoice> = {},
): OrderLineForInvoice {
  return {
    orderLineId: "line-m1",
    productName: "Wireless mouse M1",
    variantLabel: "",
    quantity: 1,
    unitPriceMinor: 5_990,
    taxRateBasisPoints: 1_900,
    discountMinor: 0,
    seller: EXTERNAL,
    ...overrides,
  };
}

function order(overrides: Partial<OrderForInvoice> = {}): OrderForInvoice {
  return {
    orderId: "O-300001",
    currency: "EUR",
    lines: [line()],
    shippingMinor: 0,
    shippingLabel: "Standard",
    shippingDiscountMinor: 0,
    discountTotalMinor: 0,
    grandTotalMinor: 5_990,
    ...overrides,
  };
}

function ok(input: OrderForInvoice) {
  const result = computeInvoice(input);
  if (!result.ok) throw new Error(result.problem.message);
  return result.invoice;
}

describe("commission per line", () => {
  it("normal case: 10 % on the line after Marketing's discount (k)", () => {
    const invoice = ok(
      order({
        lines: [line({ discountMinor: 599 })],
        discountTotalMinor: 599,
        grandTotalMinor: 5_391,
      }),
    );
    expect(invoice.commissions).toEqual([
      {
        lineNumber: 1,
        sellerId: "sel-ext",
        commissionBasisPoints: 1_000,
        commissionMinor: 539,
      },
    ]);
  });

  it("half-cent case: an exact half cent rounds up", () => {
    expect(commissionOfMinor(1_005, 1_000)).toBe(101); // 100.5 -> 101
    expect(commissionOfMinor(1_005, 1_250)).toBe(126); // 125.625 -> 126
    expect(commissionOfMinor(200, 1_250)).toBe(25);
    expect(commissionOfMinor(999, 10_000)).toBe(999);
  });

  it("internal shops pay no commission (effective rate 0)", () => {
    const invoice = ok(order({ lines: [line({ seller: INTERNAL })] }));
    expect(invoice.commissions).toEqual([
      {
        lineNumber: 1,
        sellerId: "sel-int",
        commissionBasisPoints: 0,
        commissionMinor: 0,
      },
    ]);
  });

  it("takes no commission on shipping", () => {
    const invoice = ok(
      order({ shippingMinor: 499, grandTotalMinor: 5_990 + 499 }),
    );
    expect(invoice.lines).toHaveLength(2);
    expect(invoice.commissions?.map((c) => c.lineNumber)).toEqual([1]);
  });

  it("records each seller's own rate, line by line", () => {
    const invoice = ok(
      order({
        lines: [
          line(),
          line({
            orderLineId: "line-pack",
            productName: "AA battery",
            variantLabel: "Pack of 4",
            unitPriceMinor: 500,
            seller: { sellerId: "sel-b", commissionBasisPoints: 1_250 },
          }),
        ],
        grandTotalMinor: 6_490,
      }),
    );
    expect(
      invoice.commissions?.map((c) => [c.sellerId, c.commissionMinor]),
    ).toEqual([
      ["sel-ext", 599], // share 5990 1000 10000 -> 599
      ["sel-b", 63], // share 500 1250 10000 -> 62.5 -> 63
    ]);
  });

  it("records nothing when the seller is unknown (never guessed)", () => {
    const invoice = ok(order({ lines: [line({ seller: null })] }));
    expect(invoice.commissions).toBeUndefined();
  });

  it.each([
    ["above 100 %", 10_001],
    ["negative", -1],
    ["not whole", 12.5],
  ])("error case: rejects a rate %s and writes nothing", (_, rate) => {
    const result = computeInvoice(
      order({
        lines: [
          line({
            seller: { sellerId: "sel-ext", commissionBasisPoints: rate },
          }),
        ],
      }),
    );
    expect(result).toMatchObject({
      ok: false,
      problem: { code: "INVALID_ORDER" },
    });
  });

  it("error case: rejects a seller without an ID", () => {
    const result = computeInvoice(
      order({
        lines: [
          line({ seller: { sellerId: "", commissionBasisPoints: 1_000 } }),
        ],
      }),
    );
    expect(result).toMatchObject({ ok: false });
  });
});

const head = {
  number: "INV-300001",
  orderId: "O-300001",
  currency: "EUR",
  issuedAt: new Date("2026-12-14T10:00:00Z"),
};

function stored(overrides: Record<string, unknown> = {}) {
  return {
    lineNumber: 1,
    orderLineId: "line-m1",
    description: "Wireless mouse M1",
    quantity: 1,
    grossMinor: 5_391,
    sellerId: "sel-ext",
    commissionBasisPoints: 1_000,
    commissionMinor: 539,
    orderLine: { sellerDisplayName: "Pixelwerk Electronics" },
    ...overrides,
  };
}

describe("commission views", () => {
  it("maps a stored line: sales, rate, commission and payout", () => {
    expect(toCommissionLine(head, stored())).toEqual({
      invoiceId: "INV-300001",
      orderId: "O-300001",
      issuedAt: "2026-12-14T10:00:00.000Z",
      currency: "EUR",
      lineNumber: 1,
      orderLineId: "line-m1",
      description: "Wireless mouse M1",
      quantity: 1,
      sellerId: "sel-ext",
      sellerName: "Pixelwerk Electronics",
      salesMinor: 5_391,
      commissionBasisPoints: 1_000,
      commissionRatePercent: 10,
      commissionMinor: 539,
      payoutMinor: 4_852,
    });
  });

  it.each([
    ["the shipping line", { orderLineId: null, sellerId: null }],
    [
      "an invoice from before 2.3.0",
      { sellerId: null, commissionBasisPoints: null, commissionMinor: null },
    ],
  ])("shows no commission for %s", (_, overrides) => {
    expect(toCommissionLine(head, stored(overrides))).toBeNull();
  });

  it("adds up per seller; payout = sales - commission", () => {
    const lines = [
      toCommissionLine(head, stored()),
      toCommissionLine(
        head,
        stored({ lineNumber: 2, grossMinor: 1_005, commissionMinor: 101 }),
      ),
    ] as CommissionLine[];
    expect(sellerPayouts(lines)).toEqual([
      {
        sellerId: "sel-ext",
        sellerName: "Pixelwerk Electronics",
        currency: "EUR",
        commissionRatePercent: 10,
        salesMinor: 6_396,
        commissionMinor: 640,
        payoutMinor: 5_756,
      },
    ]);
  });

  it("marks a seller whose lines carry different rates as mixed", () => {
    const lines = [
      toCommissionLine(head, stored()),
      toCommissionLine(
        { ...head, number: "INV-300002" },
        stored({
          commissionBasisPoints: 1_250,
          grossMinor: 200,
          commissionMinor: 25,
        }),
      ),
    ] as CommissionLine[];
    expect(sellerPayouts(lines)[0]).toMatchObject({
      commissionRatePercent: null,
      salesMinor: 5_591,
      commissionMinor: 564,
      payoutMinor: 5_027,
    });
  });
});

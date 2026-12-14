// Marketplace commission against a disposable PostgreSQL (contract 2.3.0). When Accounting
// approves the payment it records, on each product line, the seller's effective rate
// (Marketplace's rule: internal shops 0) and the commission on the line total incl. VAT
// after its discount, rounded half up. Skipped unless ACCOUNTING_TEST_DATABASE_URL is set.
// Expected cents from .claude/skills/accounting-tests/scripts/expected.py:
//   share 5391 1000 10000 -> 539   share 500 1000 10000 -> 50
//   share 5990 1250 10000 -> 749   share 500 1250 10000 -> 63
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  batteryPack,
  createCatalog,
  createCustomer,
  createOrder,
  M1_PROMOTION_DISCOUNT,
  mouse,
  pointAtTestDatabase,
  testDatabaseUrl,
  type Catalog,
} from "./story-fixtures";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "Marketplace commission against PostgreSQL",
  async () => {
    const { db } = await import("@/server/db");
    const payments = await import("../server/services/payments");
    const commissions = await import("../server/services/commissions");
    const invoices = await import("../server/services/invoices");
    let catalog: Catalog;
    let sellerId: string;

    const setSeller = (data: {
      commissionBasisPoints?: number;
      classification?: "INTERNAL" | "EXTERNAL";
    }) => db.seller.update({ where: { id: sellerId }, data });

    async function approvedOrder(
      lines = [
        mouse(catalog, { discountMinor: M1_PROMOTION_DISCOUNT }),
        batteryPack(catalog),
      ],
    ) {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines,
        shippingMethodId: "acc-test-standard",
        paymentStatus: "PENDING",
      });
      const approved = await payments.approvePayment(orderId);
      if (!approved.ok) throw new Error(approved.message);
      return approved.data.invoice.invoiceId;
    }

    beforeAll(async () => {
      catalog = await createCatalog(db);
      const item = await db.offerItem.findUniqueOrThrow({
        where: { id: catalog.mouseItemId },
        select: { offer: { select: { sellerId: true } } },
      });
      sellerId = item.offer.sellerId;
    });
    beforeEach(async () => {
      vi.stubEnv("LOGISTICS_API_URL", "http://127.0.0.1:9");
      await setSeller({
        commissionBasisPoints: 1_000,
        classification: "EXTERNAL",
      });
    });
    afterEach(() => vi.unstubAllEnvs());

    it("approval records the seller's rate and the commission on each product line", async () => {
      const invoiceId = await approvedOrder();
      const lines = await db.invoiceLine.findMany({
        where: { invoice: { number: invoiceId } },
        orderBy: { lineNumber: "asc" },
        select: {
          grossMinor: true,
          sellerId: true,
          commissionBasisPoints: true,
          commissionMinor: true,
        },
      });
      expect(lines).toEqual([
        {
          grossMinor: 5_391,
          sellerId,
          commissionBasisPoints: 1_000,
          commissionMinor: 539,
        },
        {
          grossMinor: 500,
          sellerId,
          commissionBasisPoints: 1_000,
          commissionMinor: 50,
        },
        // shipping: no seller, no commission
        {
          grossMinor: 499,
          sellerId: null,
          commissionBasisPoints: null,
          commissionMinor: null,
        },
      ]);
    });

    it("shows the commission per seller: sales, commission, payout", async () => {
      const invoiceId = await approvedOrder();
      const result = await commissions.getInvoiceCommission(invoiceId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          invoiceId,
          linesWithoutRate: 0,
          sellers: [
            {
              sellerId,
              sellerName: "Shop",
              commissionRatePercent: 10,
              salesMinor: 5_891,
              commissionMinor: 589,
              payoutMinor: 5_302,
            },
          ],
        },
      });
    });

    it("uses the rate Marketplace configured for the seller", async () => {
      await setSeller({ commissionBasisPoints: 1_250 });
      const invoiceId = await approvedOrder([
        mouse(catalog),
        batteryPack(catalog),
      ]);
      const result = await commissions.getInvoiceCommission(invoiceId);
      if (!result.ok) throw new Error(result.message);
      expect(result.data.lines.map((l) => l.commissionMinor)).toEqual([
        749, 63,
      ]);
    });

    it("an internal shop pays no commission, whatever its configured rate", async () => {
      await setSeller({
        classification: "INTERNAL",
        commissionBasisPoints: 1_200,
      });
      const invoiceId = await approvedOrder();
      const result = await commissions.getInvoiceCommission(invoiceId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          sellers: [
            {
              commissionRatePercent: 0,
              commissionMinor: 0,
              payoutMinor: 5_891,
            },
          ],
        },
      });
    });

    it("keeps the recorded commission when the seller's rate changes later", async () => {
      const invoiceId = await approvedOrder();
      await setSeller({ commissionBasisPoints: 2_000 });
      const result = await commissions.getInvoiceCommission(invoiceId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          sellers: [{ commissionRatePercent: 10, commissionMinor: 589 }],
        },
      });
    });

    it("leaves the commission of an invoice without recorded rates unknown", async () => {
      const invoiceId = await approvedOrder();
      await db.invoiceLine.updateMany({
        where: { invoice: { number: invoiceId } },
        data: {
          sellerId: null,
          commissionBasisPoints: null,
          commissionMinor: null,
        },
      });
      expect(await commissions.getInvoiceCommission(invoiceId)).toMatchObject({
        ok: true,
        data: { lines: [], sellers: [], linesWithoutRate: 2 },
      });
    });

    it("lists one seller's commission across invoices, with the totals", async () => {
      const first = await approvedOrder();
      const second = await approvedOrder([batteryPack(catalog)]);
      const result = await commissions.listSellerCommissions(sellerId);
      if (!result.ok) throw new Error(result.message);
      const mine = result.data.lines.filter((l) =>
        [first, second].includes(l.invoiceId),
      );
      expect(mine).toHaveLength(3);
      expect(mine.every((l) => l.sellerId === sellerId)).toBe(true);
      const sum = (pick: (l: (typeof mine)[number]) => number) =>
        mine.reduce((total, l) => total + pick(l), 0);
      expect(sum((l) => l.commissionMinor)).toBe(539 + 50 + 50);
      expect(sum((l) => l.payoutMinor)).toBe(5_391 + 500 + 500 - 639);
    });

    it("the customer's invoice stays free of commission data", async () => {
      const invoiceId = await approvedOrder();
      const result = await invoices.getInvoice(invoiceId);
      expect(JSON.stringify(result)).not.toMatch(/commission/i);
    });

    it("error cases: unknown invoice 404, malformed IDs 422", async () => {
      expect(await commissions.getInvoiceCommission("INV-none")).toMatchObject({
        ok: false,
        status: 404,
      });
      expect(await commissions.getInvoiceCommission("O-1")).toMatchObject({
        ok: false,
        status: 422,
      });
      expect(await commissions.listSellerCommissions("")).toMatchObject({
        ok: false,
        status: 422,
      });
    });
  },
);

import { beforeEach, describe, expect, it, vi } from "vitest";

// The commission routes (contract 2.3.0): Accounting staff only, like the invoice routes.

const checkAccountingStaff = vi.fn();
vi.mock("../server/session", () => ({ checkAccountingStaff }));

const getInvoiceCommission = vi.fn();
const listSellerCommissions = vi.fn();
vi.mock("../server/services/commissions", () => ({
  getInvoiceCommission,
  listSellerCommissions,
}));
vi.mock("../server/services/invoices", () => ({}));
vi.mock("../server/services/invoice-pdf", () => ({}));
vi.mock("../server/services/payments", () => ({}));

const { getInvoiceCommissionHandler, listCommissionsHandler } =
  await import("../server/actions/api-handlers");

const context = (invoiceId: string) => ({
  params: Promise.resolve({ invoiceId }),
});
const commissionUrl =
  "http://localhost/api/v1/accounting/invoices/x/commission";
const listUrl = "http://localhost/api/v1/accounting/commissions";

beforeEach(() => {
  vi.clearAllMocks();
  checkAccountingStaff.mockResolvedValue({ ok: true, mode: "staff" });
});

describe("GET /api/v1/accounting/invoices/{invoiceId}/commission", () => {
  it.each([
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
    [503, "IDENTITY_UNAVAILABLE"],
  ])(
    "answers %i (%s) without access and reads nothing",
    async (status, code) => {
      checkAccountingStaff.mockResolvedValue({ ok: false, status });
      const response = await getInvoiceCommissionHandler(
        new Request(commissionUrl),
        context("INV-1"),
      );
      expect(response.status).toBe(status);
      expect((await response.json()).error.code).toBe(code);
      expect(getInvoiceCommission).not.toHaveBeenCalled();
    },
  );

  it("needs invoices:read and returns the commission", async () => {
    getInvoiceCommission.mockResolvedValue({
      ok: true,
      data: { invoiceId: "INV-1", sellers: [] },
    });
    const response = await getInvoiceCommissionHandler(
      new Request(commissionUrl),
      context("INV-1"),
    );
    expect(checkAccountingStaff).toHaveBeenCalledWith(
      expect.anything(),
      "invoices:read",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect((await response.json()).data.invoiceId).toBe("INV-1");
  });

  it("decodes the invoice number and passes errors through", async () => {
    getInvoiceCommission.mockResolvedValue({
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "Invoice INV-1 x does not exist.",
    });
    const response = await getInvoiceCommissionHandler(
      new Request(commissionUrl),
      context("INV-1%20x"),
    );
    expect(getInvoiceCommission).toHaveBeenCalledWith("INV-1 x");
    expect(response.status).toBe(404);
  });
});

describe("GET /api/v1/accounting/commissions?sellerId=", () => {
  it("lists the seller's commission", async () => {
    listSellerCommissions.mockResolvedValue({
      ok: true,
      data: { sellerId: "sel-1", lines: [], totals: [] },
    });
    const response = await listCommissionsHandler(
      new Request(`${listUrl}?sellerId=sel-1`),
    );
    expect(listSellerCommissions).toHaveBeenCalledWith("sel-1");
    expect(response.status).toBe(200);
  });

  it("answers 422 without a seller ID", async () => {
    listSellerCommissions.mockResolvedValue({
      ok: false,
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Send the seller's ID (Seller.id).",
    });
    const response = await listCommissionsHandler(new Request(listUrl));
    expect(listSellerCommissions).toHaveBeenCalledWith("");
    expect(response.status).toBe(422);
  });

  it("answers 403 to accounts without the invoice permission", async () => {
    checkAccountingStaff.mockResolvedValue({ ok: false, status: 403 });
    const response = await listCommissionsHandler(
      new Request(`${listUrl}?sellerId=sel-1`),
    );
    expect(response.status).toBe(403);
    expect(listSellerCommissions).not.toHaveBeenCalled();
  });
});

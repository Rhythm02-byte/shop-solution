import { z } from "zod";

// Inputs Accounting accepts. Order IDs are whatever Storefront stores in Order.id
// (e.g. O-123456); invoice numbers are INV-<order number>.

export const orderIdSchema = z.string().trim().min(1).max(64);

export const invoiceNumberSchema = z
  .string()
  .trim()
  .regex(/^INV-.+$/, "An invoice number starts with INV-.")
  .max(80);

export const invoiceFilterSchema = z.strictObject({
  orderId: orderIdSchema.optional(),
  customerId: z.string().trim().min(1).max(64).optional(),
  paymentStatus: z
    .enum(["open", "paid", "partially_refunded", "refunded"])
    .optional(),
});
export type InvoiceFilter = z.output<typeof invoiceFilterSchema>;

/** A Marketplace seller ID (Seller.id, a cuid). */
export const sellerIdSchema = z.string().trim().min(1).max(64);

/** Body of POST /api/v1/accounting/invoices. */
export const invoiceOrderBodySchema = z.strictObject({
  orderId: orderIdSchema,
});

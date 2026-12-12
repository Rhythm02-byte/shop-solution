import type {
  CreateOfferInput,
  RegisterSellerInput,
  UpdateOfferInput,
} from "../../schemas/marketplace.schema";
import type {
  ApiErrorBody,
  Offer,
  Product,
  SaleLine,
  Seller,
  SellerAccount,
} from "../../types/marketplace";

// Example data in the docs. Typed as the real contract, and the request
// bodies are parsed by tests/docs.test.ts, so examples cannot drift.

const sellerId = "cmx3o23yz0004e1vo87x6y828";
const offerItemId = "cmx3o24gs0008e1vosa68lfqn";
const imageKey = `mkt_${sellerId}_c5b8f7305348e290b06d100f59f7134e`;
const images = [
  { imageKey, imageUrl: `/api/v1/marketplace/images/${imageKey}` },
];

export const offerExample: Offer = {
  offerId: "cmx3o24g90006e1vowao4m60t",
  productId: "cmx3o24g40005e1vos1k5bbck",
  sellerId,
  name: "Linen Summer Shirt",
  description: "A light shirt for warm days.",
  categorySlug: "clothing",
  attributes: { Material: "Linen", Fit: "Relaxed" },
  hasVariations: true,
  items: [
    {
      offerItemId,
      productVariantId: "cmx3o24ge0007e1voy6ehtish",
      variantCode: "v_532d49329993",
      label: "M / Blue",
      options: { Size: "M", Color: "Blue" },
      priceMinor: 4990,
      currency: "EUR",
      stock: 8,
      available: 6,
      availability: "in_stock",
      images,
      inheritsImages: true,
    },
  ],
  variationOptions: [
    { name: "Size", values: ["M"] },
    { name: "Color", values: ["Blue"] },
  ],
  priceMinor: 4990,
  maximumPriceMinor: 4990,
  currency: "EUR",
  stock: 8,
  availability: "in_stock",
  images,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  weightGrams: 180,
  status: "active",
  statusReason: null,
  updatedAt: "2026-11-30T10:00:00.000Z",
};

export const productExample: Product = {
  productId: offerExample.productId,
  name: offerExample.name,
  description: offerExample.description,
  categorySlug: offerExample.categorySlug,
  attributes: offerExample.attributes,
  status: "active",
  offers: [{ ...offerExample, sellerDisplayName: "Nordlicht Apparel" }],
};

export const sellerExample: Seller = {
  sellerId,
  displayName: "Nordlicht Apparel",
  status: "active",
  createdAt: "2026-11-30T09:00:00.000Z",
};

export const registerSellerExample: RegisterSellerInput = {
  displayName: "Nordlicht Apparel",
  legalName: "Nordlicht Apparel GmbH",
  contactEmail: "shop@example.com",
  address: {
    street: "Musterstraße 1",
    postalCode: "20095",
    city: "Hamburg",
    country: "DE",
  },
};

export const sellerAccountExample: SellerAccount = {
  ...sellerExample,
  ...registerSellerExample,
  status: "pending",
  statusReason: null,
  classification: "external",
  commissionBasisPoints: 1000,
  effectiveCommissionBasisPoints: 1000,
};

export const createOfferExample: Partial<CreateOfferInput> = {
  name: "Linen Summer Shirt",
  description: "A light shirt for warm days.",
  categorySlug: "clothing",
  attributes: { Material: "Linen", Fit: "Relaxed" },
  imageKeys: [imageKey],
  variations: [
    {
      label: "M / Blue",
      options: { Size: "M", Color: "Blue" },
      priceMinor: 4990,
      stock: 8,
      imageKeys: [],
    },
    {
      label: "L / Blue",
      options: { Size: "L", Color: "Blue" },
      priceMinor: 5290,
      stock: 5,
      imageKeys: [],
    },
  ],
};

export const updatePriceExample: UpdateOfferInput = {
  variations: [
    {
      offerItemId,
      label: "M / Blue",
      options: { Size: "M", Color: "Blue" },
      priceMinor: 4490,
      stock: 12,
      imageKeys: [],
    },
  ],
};

export const saleExample: SaleLine = {
  orderLineId: "cmx3p81aa0001e1vob2c3d4e5",
  orderId: "ORD-1001",
  offerId: offerExample.offerId,
  offerItemId,
  productName: offerExample.name,
  variantLabel: "M / Blue",
  quantity: 2,
  unitPriceMinor: 4990,
  totalMinor: 9980,
  currency: "EUR",
  placedAt: "2026-11-30T12:00:00.000Z",
  orderStatus: "placed",
  paid: true,
};

export const errorExample: ApiErrorBody = {
  error: {
    code: "VALIDATION_ERROR",
    message: "Choose a category from the shared catalog.",
    fieldErrors: { categorySlug: ['Unknown category "shirts".'] },
  },
};

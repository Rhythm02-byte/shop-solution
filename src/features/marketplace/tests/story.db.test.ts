// Marketplace's part of the demo story (level 1) through the real API handlers,
// Better Auth, PostgreSQL and the local image store. Skipped unless
// MARKETPLACE_TEST_DATABASE_URL is a disposable, migrated local database whose
// name ends in _test. How to run it: README, "Level 1 tests".
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createMarketplaceOpenApi } from "../api/openapi";
import type { Offer, SaleLine, SellerAccount } from "../types/marketplace";
import { batteries, mouseM1 } from "./story-fixtures";

const url = process.env.MARKETPLACE_TEST_DATABASE_URL;
if (url) {
  const { hostname, pathname } = new URL(url);
  if (
    !["localhost", "127.0.0.1"].includes(hostname) ||
    !pathname.endsWith("_test")
  )
    throw new Error(
      "MARKETPLACE_TEST_DATABASE_URL must be a local database whose name ends in _test.",
    );
}

const origin = "http://localhost:3000";
const base = "/api/v1/marketplace";
const run = randomUUID().slice(0, 8);
const moderator = `story-moderator-${run}@example.test`;
// The smallest file the upload accepts as PNG: the signature and padding.
const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

// Responses must have a documented status and match its schema.
const document = JSON.parse(
  JSON.stringify(createMarketplaceOpenApi()).replaceAll(
    "#/components/schemas/",
    "#/$defs/",
  ),
);
async function checkContract(
  template: string,
  method: string,
  response: Response,
) {
  const operation = document.paths[template][method.toLowerCase()];
  let documented = operation.responses[String(response.status)];
  const label = `${method} ${template} ${response.status}`;
  expect(documented, `${label} is documented`).toBeDefined();
  if (documented.$ref)
    documented =
      document.components.responses[documented.$ref.split("/").pop()];
  const schema = documented.content?.["application/json"]?.schema;
  expect(schema, `${label} has a JSON schema`).toBeDefined();
  const body = await response.json();
  const result = z
    .fromJSONSchema({ ...schema, $defs: document.components.schemas })
    .safeParse(body);
  expect(result.error?.issues, label).toBeUndefined();
  return body;
}

describe.skipIf(!url)("Marketplace story against PostgreSQL", () => {
  let imageDir: string;
  let routes: (typeof import("../server"))["marketplaceRoutes"];
  let db: (typeof import("@/server/db"))["db"];
  let auth: (typeof import("@/server/auth"))["auth"];
  const cookies = { seller: "", other: "", moderator: "" };
  const categorySlug = `story-${run}`;

  beforeAll(async () => {
    imageDir = await mkdtemp(path.join(tmpdir(), "marketplace-story-"));
    // Read on import, so set these first.
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("BETTER_AUTH_URL", origin);
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-not-used-elsewhere-01");
    vi.stubEnv("MARKETPLACE_MODERATOR_EMAILS", moderator);
    vi.stubEnv("MARKETPLACE_IMAGE_DIR", imageDir);
    vi.stubEnv("UPLOADTHING_TOKEN", ""); // keep test images on local disk
    ({ db } = await import("@/server/db"));
    ({ auth } = await import("@/server/auth"));
    ({ marketplaceRoutes: routes } = await import("../server"));
    await db.category.create({
      data: { slug: categorySlug, name: "Story products" },
    });
    cookies.seller = await signUp(`story-seller-${run}@example.test`);
    cookies.other = await signUp(`story-other-${run}@example.test`);
    cookies.moderator = await signUp(moderator);
  });

  afterAll(async () => {
    await db?.$disconnect();
    vi.unstubAllEnvs();
    if (imageDir) await rm(imageDir, { recursive: true, force: true });
  });

  async function signUp(email: string) {
    const response = await auth.handler(
      new Request(`${origin}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({
          name: "Story test",
          email,
          password: "correct-horse-battery",
        }),
      }),
    );
    expect(response.status).toBe(200);
    return response.headers
      .getSetCookie()
      .map((line) => line.split(";")[0])
      .join("; ");
  }

  type Handler<P> = (
    request: Request,
    context: { params: Promise<P> },
  ) => Promise<Response>;
  /** Calls a handler and checks its answer against the contract. */
  async function call<P extends Record<string, string>>(
    handler: Handler<P>,
    method: string,
    template: string,
    params: P,
    { cookie = "", body }: { cookie?: string; body?: object } = {},
  ) {
    const target = template.replace(/\{(\w+)\}/g, (_, name) => params[name]);
    const isFile = body instanceof Uint8Array;
    const response = await handler(
      new Request(origin + base + target, {
        method,
        headers: {
          cookie,
          origin,
          "content-type": isFile ? "image/png" : "application/json",
        },
        body:
          body === undefined
            ? undefined
            : isFile
              ? new Uint8Array(body)
              : JSON.stringify(body),
      }),
      { params: Promise.resolve(params) },
    );
    const { status } = response;
    const json = await checkContract(template, method, response);
    return { status, data: json.data, code: json.error?.code };
  }

  it("only lets a moderator approve another shop as internal", async () => {
    const shop = {
      displayName: "Classification Story Shop",
      legalName: "Classification Story Shop GmbH",
      contactEmail: "classification@example.test",
      address: {
        street: "Shop Street 1",
        postalCode: "10115",
        city: "Berlin",
        country: "DE",
      },
    };
    const ownShop = await call(
      routes.sellers.POST,
      "POST",
      "/sellers",
      {},
      {
        cookie: cookies.moderator,
        body: shop,
      },
    );
    const otherShop = await call(
      routes.sellers.POST,
      "POST",
      "/sellers",
      {},
      {
        cookie: cookies.other,
        body: shop,
      },
    );
    expect(ownShop.status).toBe(201);
    expect(otherShop.status).toBe(201);
    const approve = (
      sellerId: string,
      cookie: string,
      classification: string,
    ) =>
      call(
        routes.approveSeller.POST,
        "POST",
        "/sellers/{sellerId}/approve",
        {
          sellerId,
        },
        { cookie, body: { classification } },
      );

    expect(
      await approve(ownShop.data.sellerId, cookies.moderator, "internal"),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(
      await approve(otherShop.data.sellerId, cookies.other, "internal"),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(
      await db.seller.findUniqueOrThrow({
        where: { id: ownShop.data.sellerId },
      }),
    ).toMatchObject({ status: "PENDING", classification: "EXTERNAL" });
    expect(
      await approve(otherShop.data.sellerId, cookies.moderator, "internal"),
    ).toMatchObject({
      status: 200,
      data: {
        status: "active",
        classification: "internal",
        commissionBasisPoints: 1000,
        effectiveCommissionBasisPoints: 0,
      },
    });
    expect(
      await approve(otherShop.data.sellerId, cookies.moderator, "external"),
    ).toMatchObject({ status: 409, code: "INVALID_STATUS_CHANGE" });
    const privateShop = await call(
      routes.mySeller.GET,
      "GET",
      "/sellers/me",
      {},
      {
        cookie: cookies.other,
      },
    );
    expect(privateShop.data.seller).toMatchObject({
      classification: "internal",
      effectiveCommissionBasisPoints: 0,
    });
    const publicShop = await call(
      routes.seller.GET,
      "GET",
      "/sellers/{sellerId}",
      {
        sellerId: otherShop.data.sellerId,
      },
    );
    expect(publicShop.data).not.toHaveProperty("classification");
    expect(publicShop.data).not.toHaveProperty(
      "effectiveCommissionBasisPoints",
    );
  });

  it("step d: shop, listing and approval, with prices and stock for checkout", async () => {
    const shop = {
      displayName: "Story Shop",
      legalName: "Story Shop GmbH",
      contactEmail: "shop@example.test",
      address: {
        street: "Teststr. 1",
        postalCode: "94469",
        city: "Deggendorf",
        country: "DE",
      },
    };
    // Without a login nobody can open a shop.
    expect(
      await call(
        routes.sellers.POST,
        "POST",
        "/sellers",
        {},
        {
          body: shop,
        },
      ),
    ).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });

    const opened = await call(
      routes.sellers.POST,
      "POST",
      "/sellers",
      {},
      {
        cookie: cookies.seller,
        body: shop,
      },
    );
    expect(opened.status).toBe(201);
    const { sellerId } = opened.data as SellerAccount;
    expect(opened.data).toMatchObject({
      status: "pending",
      classification: "external",
      commissionBasisPoints: 1000,
      effectiveCommissionBasisPoints: 1000,
    });

    const sellerPath = { sellerId };
    const upload = async (cookie: string) =>
      call(
        routes.sellerImages.POST,
        "POST",
        "/sellers/{sellerId}/images",
        sellerPath,
        { cookie, body: png },
      );
    // Another signed-in user cannot use this shop.
    expect(await upload(cookies.other)).toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });

    const offers: Offer[] = [];
    for (const product of [mouseM1, batteries]) {
      const image = await upload(cookies.seller);
      expect(image.status).toBe(201);
      const created = await call(
        routes.sellerOffers.POST,
        "POST",
        "/sellers/{sellerId}/offers",
        sellerPath,
        {
          cookie: cookies.seller,
          body: {
            ...product,
            categorySlug,
            imageKeys: [image.data.imageKey],
          },
        },
      );
      expect(created).toMatchObject({
        status: 201,
        data: { status: "pending" },
      });
      offers.push(created.data);
    }
    const [m1, battery] = offers;
    const readOffer = (offerId: string) =>
      call(routes.offer.GET, "GET", "/offers/{offerId}", { offerId });

    // Not public before approval, and a seller cannot approve.
    expect((await readOffer(m1.offerId)).status).toBe(404);
    const approveOffer = (offerId: string, cookie: string) =>
      call(
        routes.approveOffer.POST,
        "POST",
        "/offers/{offerId}/approve",
        { offerId },
        { cookie },
      );
    expect((await approveOffer(m1.offerId, cookies.seller)).status).toBe(403);

    for (const { offerId } of offers)
      expect((await approveOffer(offerId, cookies.moderator)).status).toBe(200);
    // Still hidden while the shop is pending.
    expect((await readOffer(m1.offerId)).status).toBe(404);
    expect(
      await call(
        routes.approveSeller.POST,
        "POST",
        "/sellers/{sellerId}/approve",
        sellerPath,
        { cookie: cookies.moderator },
      ),
    ).toMatchObject({
      status: 200,
      data: { status: "active", classification: "external" },
    });

    // Now everyone can read it: M1 and its price, as used in steps f and k.
    expect(await readOffer(m1.offerId)).toMatchObject({
      status: 200,
      data: { priceMinor: 5990, currency: "EUR", availability: "in_stock" },
    });
    expect(
      await call(routes.product.GET, "GET", "/products/{productId}", {
        productId: m1.productId,
      }),
    ).toMatchObject({
      status: 200,
      data: { status: "active", offers: [{ offerId: m1.offerId }] },
    });
    const feed = await call(
      routes.catalogOffers.GET,
      "GET",
      "/catalog/offers",
      {},
    );
    expect(
      (feed.data.items as Offer[]).map((offer) => offer.offerId),
    ).toContain(m1.offerId);

    // Step f: single and pack of 4 are items with their own price and stock.
    const publicBattery = (await readOffer(battery.offerId)).data as Offer;
    expect(publicBattery.variationOptions).toEqual([
      { name: "Pack", values: ["Single", "Pack of 4"] },
    ]);
    const pack = publicBattery.items.find(
      (item) => item.options.Pack === "Pack of 4",
    )!;
    expect(pack).toMatchObject({ priceMinor: 500, available: 5 });
    // Known gap (status report): Accounting expects the code "pack-4".
    expect(pack.variantCode).toMatch(/^v_/);

    // Step l: units held by checkout are no longer available. Checkout is not
    // ours, so the test sets the held units itself.
    await db.inventoryBalance.update({
      where: { offerItemId: pack.offerItemId },
      data: { held: 5 },
    });
    const held = (await readOffer(battery.offerId)).data as Offer;
    expect(
      held.items.find((item) => item.offerItemId === pack.offerItemId),
    ).toMatchObject({
      stock: 5,
      available: 0,
      availability: "out_of_stock",
    });

    // After step f: the seller sees the order line. Checkout writes orders, so
    // the test creates one; nobody else may read the shop's sales.
    const buyer = await db.user.findUniqueOrThrow({
      where: { email: `story-other-${run}@example.test` },
    });
    const customer = await db.customer.create({ data: { userId: buyer.id } });
    const cart = await db.cart.create({
      data: { customerId: customer.id, currency: "EUR" },
    });
    const orderId = `story-order-${run}`;
    const itemId = m1.items[0].offerItemId;
    await db.order.create({
      data: {
        id: orderId,
        currency: "EUR",
        itemsSubtotalMinor: 5990,
        shippingMinor: 0,
        discountTotalMinor: 0,
        taxTotalMinor: 956,
        grandTotalMinor: 5990,
        cart: {
          connect: {
            id_customerId: { id: cart.id, customerId: customer.id },
          },
        },
        customer: { connect: { id: customer.id } },
        shippingMethod: {
          create: {
            id: `story-shipping-${run}`,
            carrierCode: "test",
            name: "Test",
            minDeliveryDays: 1,
            maxDeliveryDays: 2,
            priceMinor: 0,
            currency: "EUR",
          },
        },
        lines: {
          create: {
            offerItem: { connect: { id: itemId } },
            productName: m1.name,
            variantLabel: m1.items[0].label,
            categorySlug,
            sellerDisplayName: shop.displayName,
            quantity: 1,
            unitPriceMinor: 5990,
            taxRateBasisPoints: 1900,
            taxMinor: 956,
            totalMinor: 5990,
          },
        },
        payments: {
          create: {
            operationKey: `story-payment-${run}`,
            provider: "test",
            status: "CONFIRMED",
            amountMinor: 5990,
            confirmedAt: new Date(),
          },
        },
      },
    });
    const sales = (cookie: string) =>
      call(
        routes.sellerSales.GET,
        "GET",
        "/sellers/{sellerId}/sales",
        sellerPath,
        { cookie },
      );
    expect((await sales(cookies.other)).status).toBe(403);
    const own = await sales(cookies.seller);
    expect(own.data as SaleLine[]).toMatchObject([
      { orderId, offerItemId: itemId, totalMinor: 5990, paid: true },
    ]);
  });
});

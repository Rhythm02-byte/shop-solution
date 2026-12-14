import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ handleDiscoveryRequest: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/search-recommendations/server", () => ({
  handleDiscoveryRequest: mocks.handleDiscoveryRequest,
}));

import { parseSearchFilters } from "../schemas/catalog-search.schema";
import { searchCatalog } from "../server/services/catalog-search";
import { getSearchPriceRange } from "../server/actions/get-search-price-range";
import { listBoughtTogether } from "../server/actions/list-bought-together";

const CATALOG_ID = "cmx4dxmrj000paghj5561c4ex";
const json = (body: unknown, status = 200) => Response.json(body, { status });
const calledUrl = () =>
  new URL((mocks.handleDiscoveryRequest.mock.calls[0][1] as Request).url);

beforeEach(() => mocks.handleDiscoveryRequest.mockReset());

describe("parseSearchFilters", () => {
  it("turns euro prices into cents and keeps a known sort", () => {
    expect(
      parseSearchFilters({
        sort: "price_asc",
        minPrice: "10",
        maxPrice: "25,5",
      }),
    ).toEqual({ sort: "price_asc", minPriceMinor: 1000, maxPriceMinor: 2550 });
  });

  it("drops values that don't parse instead of failing", () => {
    expect(
      parseSearchFilters({ sort: "random", minPrice: "-5", maxPrice: "abc" }),
    ).toEqual({});
    expect(parseSearchFilters({ minPrice: ["1", "2"] })).toEqual({});
  });

  it("leaves out the default sort and puts swapped bounds in order", () => {
    expect(
      parseSearchFilters({ sort: "relevance", minPrice: "50", maxPrice: "20" }),
    ).toEqual({ minPriceMinor: 2000, maxPriceMinor: 5000 });
  });
});

describe("searchCatalog", () => {
  it("sends sort and price bounds to Search & Recommendations", async () => {
    mocks.handleDiscoveryRequest.mockResolvedValue(
      json({ data: { items: [], total: 0 } }),
    );
    await searchCatalog("lamp", {
      sort: "price_desc",
      minPriceMinor: 1000,
      maxPriceMinor: 5000,
    });
    const params = calledUrl().searchParams;
    expect(params.get("sort")).toBe("price_desc");
    expect(params.get("minPriceMinor")).toBe("1000");
    expect(params.get("maxPriceMinor")).toBe("5000");
  });
});

describe("getSearchPriceRange", () => {
  it("returns the price range of the matches", async () => {
    mocks.handleDiscoveryRequest.mockResolvedValue(
      json({
        data: { priceRange: { minPriceMinor: 999, maxPriceMinor: 12900 } },
      }),
    );
    await expect(getSearchPriceRange("lamp")).resolves.toEqual({
      minPriceMinor: 999,
      maxPriceMinor: 12900,
    });
    expect(mocks.handleDiscoveryRequest.mock.calls[0][0]).toBe("facets");
  });

  it("returns null when the call fails", async () => {
    mocks.handleDiscoveryRequest.mockRejectedValueOnce(new Error("down"));
    await expect(getSearchPriceRange("lamp")).resolves.toBeNull();
  });
});

describe("listBoughtTogether", () => {
  it("maps also-bought items to product cards", async () => {
    mocks.handleDiscoveryRequest.mockResolvedValue(
      json({
        data: {
          items: [
            {
              offerId: "o1",
              productId: "p1",
              sellerId: "s1",
              name: "Yoga Mat",
              category: "sports-outdoor",
              imageUrls: ["https://example.test/a.png"],
              priceMinor: 2499,
              currency: "EUR",
              availability: "out_of_stock",
            },
          ],
        },
      }),
    );
    await expect(listBoughtTogether(CATALOG_ID)).resolves.toEqual([
      {
        productId: "p1",
        name: "Yoga Mat",
        category: "sports-outdoor",
        price: 24.99,
        images: ["https://example.test/a.png"],
        inStock: false,
      },
    ]);
    expect(mocks.handleDiscoveryRequest.mock.calls[0][0]).toBe("also-bought");
    expect(calledUrl().searchParams.get("productId")).toBe(CATALOG_ID);
  });

  it("never sends a sample storefront id such as P-2", async () => {
    await expect(listBoughtTogether("P-2")).resolves.toEqual([]);
    expect(mocks.handleDiscoveryRequest).not.toHaveBeenCalled();
  });

  it("returns nothing when the product is unknown or the call fails", async () => {
    mocks.handleDiscoveryRequest.mockResolvedValueOnce(
      json({ error: { code: "PRODUCT_NOT_FOUND" } }, 404),
    );
    await expect(listBoughtTogether(CATALOG_ID)).resolves.toEqual([]);
    mocks.handleDiscoveryRequest.mockRejectedValueOnce(new Error("down"));
    await expect(listBoughtTogether(CATALOG_ID)).resolves.toEqual([]);
  });
});

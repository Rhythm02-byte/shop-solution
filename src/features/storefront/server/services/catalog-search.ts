import "server-only";
import { handleDiscoveryRequest } from "@/features/search-recommendations/server";
import type { ProductCardData } from "@/features/storefront/components/ProductCard";
import type { SearchFilters } from "@/features/storefront/schemas/catalog-search.schema";

type SearchItem = {
  productId: string;
  offerId: string;
  name: string;
  category: string;
  imageUrls: string[];
  priceMinor: number;
  availability: "in_stock" | "out_of_stock";
};

/**
 * Public catalog search. Empty q browses active offers; `category` is a
 * Marketplace category slug.
 */
export async function searchCatalog(
  query: string,
  options: {
    category?: string;
    page?: number;
    pageSize?: number;
  } & SearchFilters = {},
): Promise<
  | {
      status: "ok";
      items: (ProductCardData & { offerId: string })[];
      /** Matches across all pages. */
      total: number;
    }
  | { status: "error" }
> {
  const params = new URLSearchParams({
    q: query,
    pageSize: String(options.pageSize ?? 24),
    page: String(options.page ?? 1),
  });
  if (options.category) params.set("category", options.category);
  if (options.sort) params.set("sort", options.sort);
  if (options.minPriceMinor !== undefined)
    params.set("minPriceMinor", String(options.minPriceMinor));
  if (options.maxPriceMinor !== undefined)
    params.set("maxPriceMinor", String(options.maxPriceMinor));
  const response = await handleDiscoveryRequest(
    "search",
    new Request(`http://localhost/api/v1/search?${params}`),
  );
  if (!response.ok) return { status: "error" };
  const body = (await response.json()) as {
    data?: { items?: SearchItem[]; total?: number };
  };
  const items = body.data?.items;
  if (!Array.isArray(items)) return { status: "error" };
  return {
    status: "ok",
    total:
      typeof body.data?.total === "number" ? body.data.total : items.length,
    items: items.map((item) => ({
      offerId: item.offerId,
      productId: item.productId,
      name: item.name,
      category: item.category,
      price: item.priceMinor / 100,
      images: item.imageUrls,
      inStock: item.availability === "in_stock",
    })),
  };
}

import "server-only";
import { z } from "zod";
import { handleDiscoveryRequest } from "@/features/search-recommendations/server";
import type { ProductCardData } from "@/features/storefront/components/ProductCard";

export const BOUGHT_TOGETHER_LIMIT = 4;

// Catalog product ids are Prisma cuids. Sample storefront ids such as P-2
// are not in the catalog, so they are not sent at all.
const productIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9]{20,40}$/);

const responseSchema = z.object({
  data: z.object({
    items: z.array(
      z.object({
        productId: z.string(),
        name: z.string(),
        category: z.string(),
        imageUrls: z.array(z.string()),
        priceMinor: z.number().int().nonnegative(),
        availability: z.enum(["in_stock", "out_of_stock"]),
      }),
    ),
  }),
});

/**
 * Products bought in the same paid orders as `productId`, from Search &
 * Recommendations' also-bought. Public read: no session needed.
 * `category` is the Marketplace slug; the page maps it to a display name.
 * Never throws: an empty list when there is no purchase evidence, the id is
 * not a catalog id, or the call fails. The section is then not shown.
 */
export async function listBoughtTogether(
  productId: string,
): Promise<ProductCardData[]> {
  const id = productIdSchema.safeParse(productId);
  if (!id.success) return [];
  try {
    const response = await handleDiscoveryRequest(
      "also-bought",
      new Request(
        `http://localhost/api/v1/recommendations/also-bought?${new URLSearchParams(
          { productId: id.data, limit: String(BOUGHT_TOGETHER_LIMIT) },
        )}`,
      ),
    );
    if (!response.ok) return [];
    const body = responseSchema.safeParse(await response.json());
    if (!body.success) return [];
    return body.data.data.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      category: item.category,
      price: item.priceMinor / 100,
      images: item.imageUrls,
      inStock: item.availability === "in_stock",
    }));
  } catch (error) {
    console.error("[storefront] listBoughtTogether failed", error);
    return [];
  }
}

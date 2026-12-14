import "server-only";
import { z } from "zod";
import { handleDiscoveryRequest } from "@/features/search-recommendations/server";

const querySchema = z.string().trim().max(200);

const facetsSchema = z.object({
  data: z.object({
    priceRange: z
      .object({
        minPriceMinor: z.number().int().nonnegative(),
        maxPriceMinor: z.number().int().nonnegative(),
      })
      .nullable(),
  }),
});

/**
 * Lowest and highest price (cents) among the public products matching `query`,
 * from Search & Recommendations' facets. Public read: no session needed.
 * Never throws: null when there are no matches or the call fails, so the
 * price filter simply shows no hint.
 */
export async function getSearchPriceRange(
  query: string,
): Promise<{ minPriceMinor: number; maxPriceMinor: number } | null> {
  const q = querySchema.safeParse(query);
  if (!q.success) return null;
  try {
    const response = await handleDiscoveryRequest(
      "facets",
      new Request(
        `http://localhost/api/v1/search/facets?${new URLSearchParams({ q: q.data })}`,
      ),
    );
    if (!response.ok) return null;
    const body = facetsSchema.safeParse(await response.json());
    return body.success ? body.data.data.priceRange : null;
  } catch (error) {
    console.error("[storefront] getSearchPriceRange failed", error);
    return null;
  }
}

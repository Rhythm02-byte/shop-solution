import { z } from "zod";

/** Sort orders Search & Recommendations accepts on `GET /api/v1/search`. */
export const SEARCH_SORTS = [
  "relevance",
  "price_asc",
  "price_desc",
  "name_asc",
] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

const sortSchema = z.enum(SEARCH_SORTS);

/** A euro amount typed by a customer: "25", "25.5" or "25,50". */
const euroSchema = z
  .string()
  .trim()
  .regex(/^\d{1,7}(?:[.,]\d{1,2})?$/)
  .transform((value) => Math.round(Number(value.replace(",", ".")) * 100));

export type SearchFilters = {
  sort?: SearchSort;
  minPriceMinor?: number;
  maxPriceMinor?: number;
};

/**
 * Reads `?sort=&minPrice=&maxPrice=` from the products page URL. Prices are in
 * euros there and in cents in the result. A value that doesn't parse is
 * dropped, so a hand-edited URL shows unfiltered results instead of an error.
 * Swapped bounds are put back in order.
 */
export function parseSearchFilters(params: {
  sort?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}): SearchFilters {
  const sort = sortSchema.safeParse(params.sort);
  const min = euroSchema.safeParse(params.minPrice);
  const max = euroSchema.safeParse(params.maxPrice);
  let minPriceMinor = min.success ? min.data : undefined;
  let maxPriceMinor = max.success ? max.data : undefined;
  if (
    minPriceMinor !== undefined &&
    maxPriceMinor !== undefined &&
    minPriceMinor > maxPriceMinor
  ) {
    [minPriceMinor, maxPriceMinor] = [maxPriceMinor, minPriceMinor];
  }
  return {
    ...(sort.success && sort.data !== "relevance" ? { sort: sort.data } : {}),
    ...(minPriceMinor !== undefined ? { minPriceMinor } : {}),
    ...(maxPriceMinor !== undefined ? { maxPriceMinor } : {}),
  };
}

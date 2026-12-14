/**
 * Sort and price filters for search results on /products?q=.
 *
 * A plain GET form, so it works without JavaScript: it reloads /products with
 * `q`, `sort`, `minPrice` and `maxPrice` (euros). The page parses them with
 * `parseSearchFilters` and passes them to Search & Recommendations.
 */

import Link from "next/link";
import type {
  SearchFilters as Filters,
  SearchSort,
} from "@/features/storefront/schemas/catalog-search.schema";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { ROUTES } from "@/features/storefront/utils/routes";

const SORT_LABELS: Record<SearchSort, string> = {
  relevance: "Best match",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
  name_asc: "Name: A to Z",
};

const euros = (minor: number | undefined) =>
  minor === undefined ? "" : (minor / 100).toFixed(2);

export default function SearchFilters({
  query,
  filters,
  priceRange,
}: {
  query: string;
  filters: Filters;
  /** Cheapest and dearest match (cents), shown as hints. */
  priceRange: { minPriceMinor: number; maxPriceMinor: number } | null;
}) {
  const active =
    filters.sort !== undefined ||
    filters.minPriceMinor !== undefined ||
    filters.maxPriceMinor !== undefined;
  return (
    <form
      action={ROUTES.catalogue}
      method="get"
      aria-label="Sort and filter results"
      className="card p-4 flex flex-wrap items-end gap-4"
    >
      <input type="hidden" name="q" value={query} />
      <label className="flex flex-col gap-1 text-sm">
        <span style={{ color: "var(--color-text-muted)" }}>Sort by</span>
        <select
          name="sort"
          defaultValue={filters.sort ?? "relevance"}
          className="field-input"
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span style={{ color: "var(--color-text-muted)" }}>Min price (€)</span>
        <input
          name="minPrice"
          type="text"
          inputMode="decimal"
          defaultValue={euros(filters.minPriceMinor)}
          placeholder={
            priceRange ? formatCurrency(priceRange.minPriceMinor / 100) : ""
          }
          className="field-input w-32"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span style={{ color: "var(--color-text-muted)" }}>Max price (€)</span>
        <input
          name="maxPrice"
          type="text"
          inputMode="decimal"
          defaultValue={euros(filters.maxPriceMinor)}
          placeholder={
            priceRange ? formatCurrency(priceRange.maxPriceMinor / 100) : ""
          }
          className="field-input w-32"
        />
      </label>
      <button type="submit" className="btn btn-primary">
        Apply
      </button>
      {active && (
        <Link
          href={`${ROUTES.catalogue}?${new URLSearchParams({ q: query })}`}
          className="btn btn-secondary"
        >
          Clear filters
        </Link>
      )}
    </form>
  );
}

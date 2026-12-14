/**
 * Product Catalogue — Journey 1 (browse a category, click a product card)
 *
 * Route: /products                  all products, 24 per page (`?page=`)
 *        /products?category=        one Marketplace category (slug or name)
 *        /products?q=               text search through Search & Recommendations
 *        /products?q=&sort=&minPrice=&maxPrice=
 *                                   search results sorted / limited by price (euros)
 *
 * Data source: Marketplace only. Browsing reads Marketplace's public offers
 * fresh on every request (`listCatalogProducts`), so new listings, prices and
 * stock show at once; `?q=` uses `searchCatalog`. The built-in demo products
 * are never listed, and a failed Marketplace read shows an error, not
 * substitutes. Out-of-stock offers are listed and marked; their product page
 * doesn't let them be added to the cart.
 * `?simulate=empty` and `?simulate=error` show the Empty / Error states (ui-spec §5).
 */

import type { Metadata } from "next";
import Link from "next/link";
import ProductCard, {
  type ProductCardData,
} from "@/features/storefront/components/ProductCard";
import { listCategories } from "@/features/marketplace/server";
import type { Category } from "@/features/marketplace/types/marketplace";
import {
  CATALOG_PAGE_SIZE,
  listCatalogProducts,
} from "@/features/storefront/server/actions/list-catalog-products";
import { searchCatalog } from "@/features/storefront/server/services/catalog-search";
import { getSearchPriceRange } from "@/features/storefront/server/actions/get-search-price-range";
import SearchFilters from "@/features/storefront/components/SearchFilters";
import {
  parseSearchFilters,
  type SearchFilters as Filters,
} from "@/features/storefront/schemas/catalog-search.schema";
import { ROUTES } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "Products | ERP Storefront",
  description: "Browse all products of the ERP Storefront.",
};

/** `/products` URL keeping the active search or category. */
function catalogueHref(params: {
  q?: string;
  category?: string;
  page?: number;
  filters?: Filters;
}): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.category) search.set("category", params.category);
  const f = params.filters ?? {};
  if (f.sort) search.set("sort", f.sort);
  if (f.minPriceMinor !== undefined)
    search.set("minPrice", (f.minPriceMinor / 100).toFixed(2));
  if (f.maxPriceMinor !== undefined)
    search.set("maxPrice", (f.maxPriceMinor / 100).toFixed(2));
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `${ROUTES.catalogue}?${query}` : ROUTES.catalogue;
}

/** Page numbers to show: first, last, and the current page's neighbours. */
function pageNumbers(page: number, pageCount: number): (number | "gap")[] {
  const shown = new Set([1, pageCount, page - 1, page, page + 1]);
  const result: (number | "gap")[] = [];
  let previous = 0;
  for (let n = 1; n <= pageCount; n++) {
    if (!shown.has(n)) continue;
    if (n - previous > 1) result.push("gap");
    result.push(n);
    previous = n;
  }
  return result;
}

function Pagination({
  page,
  pageCount,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex justify-center">
      <ul className="flex flex-wrap items-center gap-2">
        <li>
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} className="btn btn-secondary">
              Previous
            </Link>
          ) : (
            <span
              className="btn btn-secondary"
              aria-disabled="true"
              style={{ opacity: 0.5 }}
            >
              Previous
            </span>
          )}
        </li>
        {pageNumbers(page, pageCount).map((n, index) =>
          n === "gap" ? (
            <li
              key={`gap-${index}`}
              aria-hidden="true"
              style={{ color: "var(--color-text-muted)" }}
            >
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                href={hrefFor(n)}
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
                className={`btn ${n === page ? "btn-primary" : "btn-secondary"}`}
              >
                {n}
              </Link>
            </li>
          ),
        )}
        <li>
          {page < pageCount ? (
            <Link href={hrefFor(page + 1)} className="btn btn-secondary">
              Next
            </Link>
          ) : (
            <span
              className="btn btn-secondary"
              aria-disabled="true"
              style={{ opacity: 0.5 }}
            >
              Next
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}

function FilterLink({
  href,
  label,
  isActive,
}: {
  href: string;
  label: string;
  isActive: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={`btn ${isActive ? "btn-primary" : "btn-secondary"}`}
    >
      {label}
    </Link>
  );
}

export default async function ProductsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const {
    category,
    simulate,
    q,
    page: pageParam,
    sort,
    minPrice,
    maxPrice,
  } = await props.searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  // Sort and price filters apply to search results only.
  const filters: Filters =
    query.length > 0 ? parseSearchFilters({ sort, minPrice, maxPrice }) : {};
  const hasFilters = Object.keys(filters).length > 0;
  const parsedPage = typeof pageParam === "string" ? Number(pageParam) : 1;
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  let categories: Category[] = [];
  let categoriesFailed = false;
  try {
    categories = await listCategories();
  } catch (error) {
    console.error("[storefront] listCategories failed", error);
    categoriesFailed = true;
  }
  const categoryNames = new Map(categories.map((c) => [c.slug, c.name]));
  const requested =
    query.length === 0 && typeof category === "string"
      ? category.trim().toLowerCase()
      : "";
  const activeCategory =
    categories.find(
      (c) => c.slug === requested || c.name.toLowerCase() === requested,
    ) ?? null;

  // A category Marketplace doesn't have shows nothing rather than everything;
  // if the categories couldn't be read, the filter can't be applied at all.
  const unknownCategory =
    requested.length > 0 && activeCategory === null && !categoriesFailed;
  const filterUnavailable = requested.length > 0 && categoriesFailed;

  let hasError = simulate === "error" || filterUnavailable;
  let products: (ProductCardData & { offerId: string })[] = [];
  let total = 0;
  let pageCount = 1;
  let priceRange: Awaited<ReturnType<typeof getSearchPriceRange>> = null;
  if (!hasError && simulate !== "empty" && !unknownCategory) {
    if (query.length > 0) {
      const [result, range] = await Promise.all([
        searchCatalog(query, {
          page,
          pageSize: CATALOG_PAGE_SIZE,
          ...filters,
        }),
        getSearchPriceRange(query),
      ]);
      priceRange = range;
      if (result.status === "ok") {
        products = result.items.map((item) => ({
          ...item,
          category: categoryNames.get(item.category) ?? item.category,
        }));
        total = result.total;
        pageCount = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
      } else hasError = true;
    } else {
      const result = await listCatalogProducts({
        category: activeCategory?.slug,
        page,
      });
      if (result.status === "ok") {
        products = result.items.map((item) => ({
          ...item,
          category: categoryNames.get(item.categorySlug) ?? item.category,
        }));
        total = result.total;
        pageCount = result.pageCount;
      } else hasError = true;
    }
  }

  const hrefFor = (n: number) =>
    catalogueHref({
      q: query || undefined,
      category: activeCategory?.slug,
      page: n,
      filters,
    });
  const firstShown = (page - 1) * CATALOG_PAGE_SIZE + 1;
  const lastShown = firstShown + products.length - 1;
  const pastLastPage = !hasError && products.length === 0 && total > 0;

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8 flex flex-col gap-6">
      <nav
        aria-label="Breadcrumb"
        className="text-sm"
        style={{ color: "var(--color-text-muted)" }}
      >
        <ol className="flex items-center gap-2">
          <li>
            <Link href={ROUTES.home}>Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" style={{ color: "var(--color-text-main)" }}>
            Products
          </li>
        </ol>
      </nav>

      <h1
        className="text-2xl font-bold"
        style={{ color: "var(--color-text-main)" }}
      >
        Products
      </h1>

      <nav aria-label="Filter by category">
        <ul className="flex flex-wrap gap-2">
          <li>
            <FilterLink
              href={ROUTES.catalogue}
              label="All"
              isActive={activeCategory === null && query.length === 0}
            />
          </li>
          {categories.map((c) => (
            <li key={c.slug}>
              <FilterLink
                href={catalogueHref({ category: c.slug })}
                label={c.name}
                isActive={activeCategory?.slug === c.slug}
              />
            </li>
          ))}
        </ul>
        {categoriesFailed && (
          <p
            role="status"
            className="text-sm mt-2"
            style={{ color: "var(--color-text-muted)" }}
          >
            Categories could not be loaded right now.
          </p>
        )}
      </nav>

      {query.length > 0 && !hasError && (
        <SearchFilters
          query={query}
          filters={filters}
          priceRange={priceRange}
        />
      )}

      <section
        aria-labelledby="results-heading"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="results-heading"
            className="text-lg font-semibold"
            style={{ color: "var(--color-text-main)" }}
          >
            {query.length > 0
              ? `Results for “${query}”`
              : (activeCategory?.name ??
                (requested.length > 0 ? category : "All products"))}
            {!hasError && (
              <span
                className="font-normal"
                style={{ color: "var(--color-text-muted)" }}
              >
                {" "}
                ({total})
              </span>
            )}
          </h2>
          {!hasError && products.length > 0 && pageCount > 1 && (
            <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
              Showing {firstShown}–{lastShown} of {total}
            </p>
          )}
        </div>

        {hasError ? (
          <div
            role="alert"
            className="card p-6 text-sm flex flex-col items-start gap-3"
          >
            <p style={{ color: "var(--color-error)" }}>
              Could not load products. Please try again later.
            </p>
            <Link href={hrefFor(page)} className="btn btn-secondary">
              Try again
            </Link>
          </div>
        ) : pastLastPage ? (
          <div className="card p-6 text-sm flex flex-col items-start gap-3">
            <p style={{ color: "var(--color-text-muted)" }}>
              This page has no products. There are {pageCount}{" "}
              {pageCount === 1 ? "page" : "pages"}.
            </p>
            <Link href={hrefFor(1)} className="btn btn-secondary">
              Go to the first page
            </Link>
          </div>
        ) : products.length === 0 ? (
          <p
            className="card p-6 text-sm"
            style={{ color: "var(--color-text-muted)" }}
          >
            {query.length > 0
              ? hasFilters
                ? `No products matched “${query}” with these filters.`
                : `No products matched “${query}”.`
              : requested.length > 0
                ? "No products in this category yet."
                : "No products available at the moment."}
          </p>
        ) : (
          <>
            <ul className="product-grid">
              {products.map((product) => (
                <li key={product.offerId}>
                  <ProductCard product={product} showAvailability />
                </li>
              ))}
            </ul>
            <Pagination page={page} pageCount={pageCount} hrefFor={hrefFor} />
          </>
        )}
      </section>
    </div>
  );
}

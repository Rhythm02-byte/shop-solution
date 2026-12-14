"use client";

/**
 * Related Products — product detail page, below the product details.
 *
 * Shows up to 4 related products with the shared ProductCard. Data comes from
 * loadRelatedProducts(), which calls Search & Recommendations
 * (GET /api/v1/recommendations/similar) against the shop catalog. A fixed
 * preview list is used only when NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=mock,
 * and that list is marked with a "Preview data" badge.
 *
 * States: loading (skeleton), loaded, empty, error (with "Try again").
 * Force them in development with ?simulate=related-loading | related-empty |
 * related-error (see src/data/README.md).
 */

import { useCallback, useEffect, useState } from "react";
import ProductCard, {
  type ProductCardData,
} from "@/features/storefront/components/ProductCard";
import { mockProducts } from "@/features/storefront/data/products";
import { minorToMajor } from "@/features/storefront/utils/pricing";
import {
  imagesForRecommendation,
  loadRelatedProducts,
  type RelatedProductsResult,
} from "@/features/storefront/server/services/related-products";
import type { RecommendationItem } from "@/features/storefront/types/recommendation";

export const RELATED_PRODUCTS_LIMIT = 4;

/**
 * Recommendation item → card data. Recommendations carry `sellerId` only, so
 * no seller name is shown; Marketplace data can fill it in once connected.
 */
function toCardData(
  item: RecommendationItem,
  categoryNames: Readonly<Record<string, string>>,
): ProductCardData {
  return {
    productId: item.productId,
    name: item.name,
    // The API returns the Marketplace category slug; show its display name.
    category: categoryNames[item.category] ?? item.category,
    price: minorToMajor(item.priceMinor),
    images: imagesForRecommendation(item.name, item.imageUrls, mockProducts),
    inStock: item.availability === "in_stock",
  };
}

function SectionShell({
  preview = false,
  children,
}: {
  preview?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby="related-products-heading" className="mt-12">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h2
          id="related-products-heading"
          className="text-xl font-semibold"
          style={{ color: "var(--color-text-main)" }}
        >
          Related Products
        </h2>
        {preview && (
          <span
            className="text-xs font-semibold px-2.5 py-0.5"
            title="Development preview: fixed sample products, not real recommendations"
            style={{
              background: "var(--color-neutral-100)",
              border: "1px dashed var(--color-frame)",
              borderRadius: "var(--radius)",
              color: "var(--color-text-muted)",
            }}
          >
            Preview data
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function RelatedProductsSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading related products…
      </p>
      <ul className="product-grid" aria-hidden="true">
        {Array.from({ length: RELATED_PRODUCTS_LIMIT }, (_, i) => (
          <li key={i} className="card flex flex-col overflow-hidden">
            <div
              className="skeleton w-full"
              style={{ aspectRatio: "1 / 1", borderRadius: 0 }}
            />
            <div className="flex flex-col gap-2 p-4">
              <div
                className="skeleton"
                style={{ width: "40%", height: "var(--font-size-xs)" }}
              />
              <div
                className="skeleton"
                style={{ width: "80%", height: "var(--font-size-base)" }}
              />
              <div
                className="skeleton"
                style={{ width: "30%", height: "var(--font-size-lg)" }}
              />
              <div
                className="skeleton mt-2"
                style={{ width: "100%", height: "40px" }}
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function RelatedProducts({
  productId,
  productName,
  categoryNames = {},
}: {
  productId: string;
  productName: string;
  /** Marketplace category slug → display name. */
  categoryNames?: Readonly<Record<string, string>>;
}) {
  const [state, setState] = useState<{
    productId: string;
    attempt: number;
    result: RelatedProductsResult;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadRelatedProducts(productId, RELATED_PRODUCTS_LIMIT, productName).then(
      (next) => {
        if (!cancelled) setState({ productId, attempt, result: next });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [productId, productName, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const result =
    state && state.productId === productId && state.attempt === attempt
      ? state.result
      : null;

  if (result === null) {
    return (
      <SectionShell>
        <RelatedProductsSkeleton />
      </SectionShell>
    );
  }

  const preview = result.source === "mock";

  if (result.status === "error") {
    return (
      <SectionShell preview={preview}>
        <div className="card flex flex-col items-start gap-3 p-6" role="alert">
          <p className="text-sm" style={{ color: "var(--color-text-main)" }}>
            Related products could not be loaded right now.
          </p>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            Try again
          </button>
        </div>
      </SectionShell>
    );
  }

  // 404 = product unknown to Search & Recommendations; customers see it as "nothing related"
  if (result.status === "not-found" || result.items.length === 0) {
    return (
      <SectionShell preview={preview}>
        <p
          className="card p-6 text-sm"
          role="status"
          style={{ color: "var(--color-text-muted)" }}
        >
          No related products are available for this item yet.
        </p>
      </SectionShell>
    );
  }

  return (
    <SectionShell preview={preview}>
      <ul className="product-grid">
        {result.items.map((item) => (
          <li key={item.offerId}>
            <ProductCard
              product={toCardData(item, categoryNames)}
              showAvailability
            />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

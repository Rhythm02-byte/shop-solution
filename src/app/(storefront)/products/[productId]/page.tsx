/**
 * Product Detail Page — ui-spec §3.3
 *
 * Route: /products/[productId]
 *
 * Data sources: the mock catalogue in src/data/products, then the Marketplace
 * catalog (`getProduct` from @/features/marketplace/server, contract 3.0.0) via
 * `getCatalogProduct`. For a catalog product the variation choices pick one
 * Marketplace offer item (price, stock, offerItemId); see utils/catalog-product.
 * Rendered on every request so catalog prices and stock are current.
 * The interactive parts (image gallery + viewer, variations, quantity,
 * add to cart, wishlist, sticky bar, share menu) are client components;
 * everything else renders on the server. ProductSelectionProvider shares the
 * chosen variations between the panel and the gallery, so choosing a colour
 * with its own photo shows it.
 *
 * Layout (public/Layouts/ProductPageLayout.png):
 *   Left  — scrollable thumbnail column + main image (click to enlarge/zoom).
 *   Right — seller name + verified badge, product name + Share, unit price
 *           (incl. VAT), variations, shipping time, return policy, quantity,
 *           Add to cart + wishlist. A sticky Add to cart bar appears once
 *           that button scrolls out of view.
 *   Below — expandable sections (Description, Details, Shipping & returns),
 *           then Related Products from
 *           Search & Recommendations (GET /api/v1/recommendations/similar).
 * Stacks to one column below 768px.
 * States: loading.tsx (skeleton), error.tsx, not-found.tsx (ui-spec §5).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductGallery from "@/features/storefront/components/ProductGallery";
import RelatedProducts from "@/features/storefront/components/RelatedProducts";
import BoughtTogether from "@/features/storefront/components/BoughtTogether";
import ProductPurchasePanel from "@/features/storefront/components/ProductPurchasePanel";
import ProductDeliveryInfo from "@/features/storefront/components/ProductDeliveryInfo";
import ProductInfoSections from "@/features/storefront/components/ProductInfoSections";
import { ProductSelectionProvider } from "@/features/storefront/components/ProductSelectionContext";
import ShareButton from "@/features/storefront/components/ShareButton";
import {
  getCatalogProduct,
  listBoughtTogether,
} from "@/features/storefront/server";
import { listCategories } from "@/features/marketplace/server";
import {
  mockProducts,
  getProductById,
} from "@/features/storefront/data/products";
import type { Product } from "@/features/storefront/types/product";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { hasPriceRange } from "@/features/storefront/utils/catalog-product";
import { ROUTES, categoryUrl } from "@/features/storefront/utils/routes";

// Catalog prices and stock change; without this the page would be cached
// indefinitely after its first render (Next.js 16, no Cache Components).
export const revalidate = 0;

export function generateStaticParams() {
  return mockProducts.map((product) => ({ productId: product.productId }));
}

/** Marketplace category slug → display name; empty if categories fail to load. */
async function loadCategoryNames(): Promise<Record<string, string>> {
  try {
    const categories = await listCategories();
    return Object.fromEntries(categories.map((c) => [c.slug, c.name]));
  } catch (error) {
    console.error("[storefront] listCategories failed", error);
    return {};
  }
}

async function loadProduct(productId: string): Promise<Product | null> {
  return getProductById(productId) ?? (await getCatalogProduct(productId));
}

// ---------------------------------------------------------------------------
// generateMetadata — called by Next.js to build <head> tags per product
// ---------------------------------------------------------------------------
export async function generateMetadata(props: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  const { productId } = await props.params;
  const product = await loadProduct(productId);

  if (!product) return { title: "Product not found | ERP Storefront" };
  return {
    title: `${product.name} | ERP Storefront`,
    description: product.summary,
  };
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------
export default async function ProductDetailPage(props: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await props.params;
  const product = await loadProduct(productId);

  if (!product) notFound();

  const [categoryNames, boughtTogether] = await Promise.all([
    loadCategoryNames(),
    listBoughtTogether(product.productId),
  ]);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round((1 - product.price / product.originalPrice) * 100)
      : null;

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 text-sm"
        style={{ color: "var(--color-text-muted)" }}
      >
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href={ROUTES.home}>Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={ROUTES.catalogue}>Products</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={categoryUrl(product.category)}>{product.category}</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" style={{ color: "var(--color-text-main)" }}>
            {product.name}
          </li>
        </ol>
      </nav>

      <ProductSelectionProvider product={product}>
        <div className="pdp-layout">
          {/* ── Left: image gallery ── */}
          <section aria-label="Product images" className="pdp-layout__gallery">
            <ProductGallery
              images={product.images}
              productName={product.name}
            />
          </section>

          {/* ── Right: product info + actions ── */}
          <section
            aria-label="Product details"
            className="pdp-layout__panel flex flex-col gap-6"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span style={{ color: "var(--color-text-muted)" }}>
                  Sold by
                </span>
                <span
                  className="font-semibold"
                  style={{ color: "var(--color-text-main)" }}
                >
                  {product.sellerName}
                </span>
                {/* Marketplace only passes approved sellers to the Storefront */}
                <span
                  className="pdp-seller-badge"
                  title="Approved seller on this marketplace"
                >
                  <ShieldCheckIcon />
                  Verified seller
                </span>
              </div>

              <div className="pdp-title-row">
                <h1 className="pdp-title">{product.name}</h1>
                <ShareButton title={product.name} />
              </div>

              <div>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className="text-3xl font-bold"
                    style={{ color: "var(--color-primary)" }}
                  >
                    <span className="sr-only">Unit price: </span>
                    {hasPriceRange(product) && (
                      <span className="text-base font-semibold">From </span>
                    )}
                    {formatCurrency(product.price)}
                  </span>
                  {product.originalPrice && discountPercent !== null && (
                    <>
                      <s
                        className="text-base"
                        style={{ color: "var(--color-text-muted)" }}
                      >
                        <span className="sr-only">Previous price: </span>
                        {formatCurrency(product.originalPrice)}
                      </s>
                      <span className="pdp-sale-badge">
                        −{discountPercent}%
                      </span>
                    </>
                  )}
                </p>
                <p
                  className="text-sm mt-1"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  incl. VAT
                </p>
              </div>

              <p
                className="text-sm font-medium"
                style={{
                  color: product.inStock
                    ? "var(--color-success)"
                    : "var(--color-error)",
                }}
              >
                <span aria-hidden="true">{product.inStock ? "● " : "○ "}</span>
                {product.inStock ? "In stock" : "Out of stock"}
              </p>
            </div>

            <hr
              style={{ border: 0, borderTop: "1px solid var(--color-frame)" }}
            />

            <ProductPurchasePanel
              product={product}
              deliveryInfo={<ProductDeliveryInfo inStock={product.inStock} />}
            />
          </section>
        </div>
      </ProductSelectionProvider>

      {/* ── Description, details, shipping & returns (expandable) ── */}
      <section aria-label="Product information" className="mt-12">
        <ProductInfoSections product={product} />
      </section>

      {/* ── Related products: Search & Recommendations catalog API ── */}
      <RelatedProducts
        productId={product.productId}
        productName={product.name}
        categoryNames={categoryNames}
      />

      {/* ── Bought together: hidden when there is no purchase evidence ── */}
      <BoughtTogether
        products={boughtTogether.map((item) => ({
          ...item,
          category: categoryNames[item.category] ?? item.category,
        }))}
      />
    </div>
  );
}

function ShieldCheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2l8 3v6c0 5.25-3.5 9.74-8 11-4.5-1.26-8-5.75-8-11V5l8-3zm-1.2 13.6l6-6-1.4-1.4-4.6 4.6-2.2-2.2-1.4 1.4 3.6 3.6z" />
    </svg>
  );
}

/**
 * Bought together — product detail page, below Related Products.
 *
 * Products bought in the same paid orders, from Search & Recommendations'
 * also-bought (`listBoughtTogether`). The page renders this only when there
 * are items, so customers never see an empty or failed section.
 */

import ProductCard, {
  type ProductCardData,
} from "@/features/storefront/components/ProductCard";

export default function BoughtTogether({
  products,
}: {
  products: readonly ProductCardData[];
}) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="bought-together-heading" className="mt-12">
      <h2
        id="bought-together-heading"
        className="text-xl font-semibold mb-4"
        style={{ color: "var(--color-text-main)" }}
      >
        Customers also bought
      </h2>
      <ul className="product-grid">
        {products.map((product) => (
          <li key={product.productId}>
            <ProductCard product={product} showAvailability />
          </li>
        ))}
      </ul>
    </section>
  );
}

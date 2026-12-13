import Link from "next/link";
import { redirect } from "next/navigation";
import { getUserSession } from "@/lib/auth/session";
import { catalogueRatesVisible } from "@/lib/catalogue/rates";
import { listUserFavourites } from "@/lib/favourites/service";
import { ProductCard, productGridClassName } from "@/components/catalogue/product-card";
import { SiteShell } from "@/components/catalogue/site-shell";
import { fallbackImage } from "@/lib/media";
import { cn } from "@/lib/utils";

export default async function FavouritesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; category?: string }>;
}) {
  const account = await getUserSession();
  if (!account) redirect("/login?returnTo=/favourites");

  const { view, category } = await searchParams;
  const categoryWise = view !== "all";
  const [favourites, showRates] = await Promise.all([listUserFavourites(account.id), catalogueRatesVisible()]);

  const cards = favourites.map((row) => ({
    id: row.productId,
    variantId: row.variantId,
    name: row.name,
    brand: row.brandName || "",
    category: row.categoryName,
    categorySlug: row.categorySlug,
    mrp: showRates ? Number(row.mrp) : 0,
    price: showRates ? Number(row.mrp) : 0,
    image: row.image || fallbackImage,
    sku: row.sku || "",
    favourited: true as const,
    outOfStock: Boolean(row.outOfStock),
    categoryId: row.categoryId,
  }));

  const filtered = category
    ? cards.filter((card) => card.categorySlug === category)
    : cards;

  const byCategory = new Map<string, typeof filtered>();
  for (const card of filtered) {
    const key = card.categorySlug;
    const list = byCategory.get(key) ?? [];
    list.push(card);
    byCategory.set(key, list);
  }

  return (
    <SiteShell>
      <main className="pvrd-page space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold text-primary">Favourites</h1>
            <p className="text-sm text-muted-foreground">
              {cards.length ? `${cards.length} saved product${cards.length === 1 ? "" : "s"}` : "No favourites yet."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/favourites?view=category"
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                categoryWise ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
              )}
            >
              Category-wise View
            </Link>
            <Link
              href="/favourites?view=all"
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                !categoryWise ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
              )}
            >
              View All
            </Link>
          </div>
        </div>

        {!cards.length ? (
          <p className="text-sm text-muted-foreground">
            Tap the heart on any product to save it here.{" "}
            <Link href="/products" className="font-medium text-primary hover:underline">
              Browse products
            </Link>
          </p>
        ) : categoryWise ? (
          <div className="space-y-8">
            {[...byCategory.entries()].map(([slug, items]) => (
              <section key={slug} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-semibold">{items[0]?.category}</h2>
                  <Link href={`/favourites?view=category&category=${slug}`} className="text-sm text-primary hover:underline">
                    Filter
                  </Link>
                </div>
                <div className={cn(productGridClassName)}>
                  {items.map((product) => (
                    <ProductCard key={`${product.id}-${product.variantId ?? "parent"}`} product={product} showRates={showRates} signedIn favourited />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className={cn(productGridClassName)}>
            {filtered.map((product) => (
              <ProductCard key={`${product.id}-${product.variantId ?? "parent"}`} product={product} showRates={showRates} signedIn favourited />
            ))}
          </div>
        )}
      </main>
    </SiteShell>
  );
}

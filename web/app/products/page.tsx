import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { catalogueBatchSize, pageCatalogue, publicBrands, publicCategories } from "@/lib/catalogue";
import { getUserSession } from "@/lib/auth/session";
import { catalogueRatesVisible, publicCatalogueSort } from "@/lib/catalogue/rates";
import { listFavouritedKeys } from "@/lib/favourites/service";
import { productCount } from "@/lib/format";
import { audienceFromUserType, isTradeAccount } from "@/lib/pricing";
import { GuestOffer } from "@/components/catalogue/account-benefits";
import { PageHero } from "@/components/catalogue/page-hero";
import { CategoryCard } from "@/components/catalogue/category-card";
import { MediaImage } from "@/components/catalogue/media-image";
import { ProductListBar } from "@/components/catalogue/product-list-bar";
import { ProductStream } from "@/components/catalogue/product-stream";
import { Button } from "@/components/ui/button";

export default async function PublicProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; subcategory?: string; brand?: string; sort?: string }>;
}) {
  const { q, category, subcategory, brand, sort } = await searchParams;
  const brandQuery = brand?.trim() || undefined;
  const [categories, brands, account, showRates] = await Promise.all([
    publicCategories(),
    publicBrands(),
    getUserSession(),
    catalogueRatesVisible(),
  ]);
  const trade = isTradeAccount(account?.userType);
  const audience = audienceFromUserType(account?.userType);
  const activeCategory = categories.find(
    (item) => item.slug === category || item.name.toLowerCase() === category?.toLowerCase(),
  );
  const activeSubcategory = activeCategory?.allSubcategories.find(
    (item) => item.slug === subcategory || item.name.toLowerCase() === subcategory?.toLowerCase(),
  );
  const activeBrand = brandQuery
    ? brands.find(
        (item) => item.id === brandQuery || item.name.trim().toLowerCase() === brandQuery.toLowerCase(),
      )
    : undefined;
  const exploreNodes: { id: string; slug: string; name: string; products: number; image: string }[] =
    activeSubcategory
      ? (activeCategory?.allSubcategories.filter((item) => item.parentId === activeSubcategory.id) ?? [])
      : (activeCategory?.subcategories ?? []);
  const activeSort = publicCatalogueSort(sort, showRates);
  const showExploreGrid = Boolean(exploreNodes.length && !q && !brandQuery);
  const page = await pageCatalogue({
    q,
    category,
    subcategory: activeSubcategory?.slug,
    brand: activeBrand?.id ?? brandQuery,
    sort: activeSort,
    trade,
    audience,
    limit: catalogueBatchSize,
    offset: 0,
  });
  const favouritedKeys = account ? await listFavouritedKeys(account.id) : new Set<string>();
  const items = page.items.map((item) => ({
    ...item,
    mrp: showRates ? item.mrp : 0,
    price: showRates ? item.mrp : 0,
    contractorPrice: null,
    consumerPrice: null,
    favourited: favouritedKeys.has(`${item.id}:${item.variantId ?? ""}`),
  }));
  const total = page.total;

  const title = activeSubcategory?.name ?? activeCategory?.name ?? "Products";
  const scopeLabel = activeSubcategory
    ? `${activeCategory?.name} · ${activeSubcategory.name}`
    : activeCategory?.name;
  const parentHref =
    activeSubcategory && activeCategory
      ? activeSubcategory.parentId
        ? `/products?category=${activeCategory.slug}&subcategory=${
            activeCategory.allSubcategories.find((item) => item.id === activeSubcategory.parentId)?.slug ?? ""
          }`
        : `/products?category=${activeCategory.slug}`
      : null;

  return (
    <main className="pvrd-page">
      {activeBrand ? (
        <section className="pvrd-card overflow-hidden p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-border bg-white p-2 sm:size-20">
                <MediaImage
                  src={activeBrand.image}
                  alt={activeBrand.name}
                  fit="contain"
                  className="h-full w-full"
                  sizes="80px"
                />
              </div>
              <div className="min-w-0">
                <p className="pvrd-kicker">
                  Brand · {productCount(total)}
                  {scopeLabel ? ` · ${scopeLabel}` : ""}
                </p>
                <h1 className="mt-1 font-heading text-2xl leading-tight font-semibold tracking-tight text-primary sm:text-3xl">
                  {activeBrand.name}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {q
                    ? `Results for “${q}” under ${activeBrand.name}${scopeLabel ? ` in ${scopeLabel}` : ""}.`
                    : activeBrand.description || `Showing ${productCount(total)} under ${activeBrand.name}.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <Button render={<Link href="/products" />} size="sm">
                See all products
                <ArrowRight data-icon="inline-end" />
              </Button>
              <Button render={<Link href="/brands" />} variant="outline" size="sm">
                All brands
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <PageHero
          eyebrow={brandQuery ? "Brand" : undefined}
          title={brandQuery ?? title}
          description={
            brandQuery
              ? `No active brand found for “${brandQuery}”.`
              : q
                ? `Results for “${q}”${scopeLabel ? ` in ${scopeLabel}` : ""}.`
                : showExploreGrid
                  ? `Explore groups inside ${title}, or browse products below.`
                  : account
                    ? "Browse the catalogue and add products to your cart to request a quotation."
                    : "Sign in to add products to your cart, request a quotation, and save favourites."
          }
          actions={
            brandQuery ? (
              <Button render={<Link href="/products" />} size="sm">
                See all products
                <ArrowRight data-icon="inline-end" />
              </Button>
            ) : undefined
          }
        />
      )}
      {account ? null : (
        <div className="mt-5">
          <GuestOffer
            next={
              activeBrand
                ? `/products?brand=${encodeURIComponent(activeBrand.name)}`
                : "/products"
            }
          />
        </div>
      )}
      <div className="mt-5 -mx-4 sm:mx-0 sm:mt-8">
        <ProductListBar
          categories={categories.map((item) => ({
            slug: item.slug,
            name: item.name,
            products: item.products,
            subcategories: item.allSubcategories,
          }))}
          brands={brands.map((item) => ({
            name: item.name,
            products: item.products,
          }))}
          query={q}
          category={activeCategory?.slug}
          subcategory={activeSubcategory?.slug}
          brand={activeBrand?.name ?? brandQuery}
          sort={activeSort}
          showRates={showRates}
        />

        {showExploreGrid && activeCategory ? (
          <div className="mt-5 px-4 sm:px-0">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-base font-semibold tracking-tight sm:text-lg">Explore</h2>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </div>
              <Link
                href={
                  activeSubcategory
                    ? `/products?category=${activeCategory.slug}&subcategory=${activeSubcategory.slug}`
                    : `/products?category=${activeCategory.slug}`
                }
                className="text-sm font-medium text-primary hover:underline"
              >
                All products
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {exploreNodes.map((item) => (
                <CategoryCard
                  key={item.id}
                  name={item.name}
                  products={item.products}
                  image={item.image}
                  href={`/products?category=${activeCategory.slug}&subcategory=${item.slug}`}
                />
              ))}
            </div>
          </div>
        ) : null}

        {activeSubcategory && activeCategory && parentHref ? (
          <div className="mt-4 px-4 sm:px-0">
            <Link href={parentHref} className="text-sm font-medium text-primary hover:underline">
              ← Back
            </Link>
          </div>
        ) : null}

        {items.length > 0 ? (
          <ProductStream
            key={`${q ?? ""}|${category ?? ""}|${subcategory ?? ""}|${activeBrand?.id ?? brandQuery ?? ""}|${activeSort}|${showRates ? "rates" : "hidden"}`}
            initialItems={items}
            total={total}
            trade={trade}
            showRates={showRates}
            query={q}
            category={category}
            subcategory={activeSubcategory?.slug}
            brand={activeBrand?.id ?? brandQuery}
            sort={activeSort}
            signedIn={Boolean(account)}
          />
        ) : (
          <div className="mt-8 px-4 sm:px-0">
            <p className="text-sm text-muted-foreground">
              {activeBrand
                ? `No products found under ${activeBrand.name}${q ? ` for “${q}”` : ""}.`
                : "No fittings match that search. Try a name, SKU, shade, finish, or size."}
            </p>
            {brandQuery || category || q ? (
              <div className="mt-4">
                <Button render={<Link href="/products" />} variant="outline" size="sm">
                  See all products
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}

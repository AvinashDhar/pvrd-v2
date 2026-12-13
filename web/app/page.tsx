import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listPublicBanners } from "@/lib/banners/queries";
import { getUserSession } from "@/lib/auth/session";
import { featuredPublicProducts, publicBrands, publicCategories, publicProductTotal } from "@/lib/catalogue";
import { catalogueRatesVisible } from "@/lib/catalogue/rates";
import { formatDate, productCount } from "@/lib/format";
import { listOfferRows, offerIsCurrent } from "@/lib/records";
import { listFavouritedKeys, listMostLiked } from "@/lib/favourites/service";
import { SiteShell } from "@/components/catalogue/site-shell";
import { ProductCard, productGridClassName } from "@/components/catalogue/product-card";
import { cn } from "@/lib/utils";
import { CategoryCard } from "@/components/catalogue/category-card";
import { MediaImage } from "@/components/catalogue/media-image";
import { BannerCarousel } from "@/components/catalogue/banner-carousel";
import { HeroSearch } from "@/components/catalogue/catalogue-search";
import { NextReleaseFrame } from "@/components/brand/next-release";
import { AccountBenefits } from "@/components/catalogue/account-benefits";
import { fallbackImage } from "@/lib/media";

export default async function HomePage() {
  const [homepageBanners, categories, featured, productTotal, brands, offers, account, mostLiked, showRates] = await Promise.all([
    listPublicBanners("homepage"),
    publicCategories(),
    featuredPublicProducts(8),
    publicProductTotal(),
    publicBrands(),
    listOfferRows(),
    getUserSession(),
    listMostLiked(8),
    catalogueRatesVisible(),
  ]);
  const favouritedKeys = account ? await listFavouritedKeys(account.id) : new Set<string>();
  const pricedFeatured = featured.map((product) => ({
    ...product,
    mrp: showRates ? product.mrp : 0,
    price: showRates ? product.mrp : 0,
    contractorPrice: null,
    consumerPrice: null,
    favourited: favouritedKeys.has(`${product.id}:${product.variantId ?? ""}`),
  }));
  const pricedLiked = mostLiked.map((product) => ({
    id: product.id,
    name: product.name,
    brand: product.brandName ?? "",
    category: product.categoryName,
    mrp: showRates ? Number(product.mrp) : 0,
    price: showRates ? Number(product.mrp) : 0,
    sku: product.sku ?? "",
    image: product.image || fallbackImage,
    favourited: favouritedKeys.has(`${product.id}:`),
    outOfStock: Boolean(product.outOfStock),
  }));
  const slides = homepageBanners.map((banner) => ({
    id: banner.id,
    title: banner.title,
    image: banner.imageUrl,
    href: banner.redirectUrl?.trim() || "/products",
  }));
  const liveOffers = offers.filter(offerIsCurrent);
  const shopCategories = categories.slice(0, 8);

  return (
    <SiteShell>
      <main>
        <section className={cn(slides.length ? "relative isolate overflow-hidden" : "relative isolate min-h-[min(72svh,620px)] overflow-hidden", "hidden md:block")}>
          <MediaImage
            src="/images/hero/showroom.jpg"
            alt=""
            priority={slides.length === 0}
            className="absolute inset-0 size-full"
            sizes="100vw"
            imageClassName="object-[center_40%]"
          />
          <div
            className={
              slides.length
                ? "absolute inset-0 bg-linear-to-r from-[#001F3D]/92 via-[#001F3D]/78 to-[#001F3D]/58"
                : "absolute inset-0 bg-linear-to-r from-[#001F3D]/88 via-[#001F3D]/55 to-[#001F3D]/20"
            }
          />
          <div className="absolute inset-0 bg-linear-to-t from-[#001F3D]/50 via-transparent to-transparent" />
          <div
            className={
              slides.length
                ? "safe-gutter relative mx-auto flex w-full max-w-7xl items-center py-8 sm:py-10"
                : "safe-gutter relative mx-auto flex min-h-[min(72svh,620px)] w-full max-w-6xl items-end py-10 sm:items-center sm:py-16"
            }
          >
            <div className={slides.length ? "page-enter grid w-full items-center gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" : "page-enter w-full max-w-xl"}>
              {slides.length > 0 ? (
                <div className="order-1 min-w-0 lg:order-2">
                  <BannerCarousel banners={slides} variant="panel" />
                </div>
              ) : null}
              <div className={slides.length ? "order-2 min-w-0 lg:order-1" : undefined}>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-lime uppercase">Catalogue · OM PVRD</p>
                <h1 className="mt-3 max-w-xl font-heading text-[2.1rem] leading-[1.12] font-semibold tracking-tight text-white sm:text-4xl lg:text-[2.35rem] xl:text-5xl">
                  Hardware fittings for every opening
                </h1>
                <p className="mt-3 max-w-md text-base leading-relaxed text-white/80">
                  Browse the current ranges, then open a category to see products and specifications.
                </p>
                <HeroSearch />
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Button render={<Link href="/products" />} size="lg" className="h-11 bg-lime px-4 text-primary hover:bg-[#8bb52e]">
                    Shop fittings
                    <ArrowRight data-icon="inline-end" />
                  </Button>
                  <Button
                    variant="outline"
                    render={<Link href="/catalogues" />}
                    size="lg"
                    className="h-11 border-white/25 bg-white/8 px-4 text-white hover:bg-white/16 hover:text-white"
                  >
                    Download catalogues
                  </Button>
                </div>
                <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm text-white/80">
                  <Stat value={String(productTotal)} label="Products" />
                  <Stat value={String(categories.length)} label="Categories" />
                  <Stat value={String(brands.length)} label="Brands" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {slides.length > 0 ? (
          <section className="safe-gutter mx-auto max-w-6xl py-4 md:hidden">
            <BannerCarousel banners={slides} variant="panel" />
          </section>
        ) : null}

        {account ? null : (
          <section className="pvrd-page !pb-0 hidden md:block">
            <AccountBenefits showActions />
          </section>
        )}

        <section className="border-b border-[#003c6c]/8 bg-white/60">
          <div className="pvrd-page !py-8 sm:!py-12">
            <SectionHeading
              kicker="Collections"
              title="Shop by category"
              href="/categories"
              action="Explore →"
            />
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {shopCategories.map((category) => (
                <CategoryCard
                  key={category.id}
                  name={category.name}
                  products={category.products}
                  image={category.image}
                  href={`/products?category=${category.slug}`}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-[#003c6c]/8 bg-white/60">
          <div className="pvrd-page !py-8 sm:!py-12">
            <SectionHeading kicker="Brands" title="Search by Brands" href="/brands" action="View all" />
            <div className="mt-6 flex gap-3 overflow-x-auto pb-2">
              {brands.slice(0, 12).map((brand) => (
                <Link
                  key={brand.id}
                  href={`/products?brand=${encodeURIComponent(brand.name)}`}
                  className="pvrd-card group flex w-28 shrink-0 flex-col items-center border border-border bg-white p-3 sm:w-32"
                >
                  <MediaImage
                    src={brand.image}
                    alt={brand.name}
                    className="aspect-square w-full rounded-lg bg-white"
                    sizes="128px"
                    fit="contain"
                    imageClassName="transition-transform duration-300 group-hover:scale-[1.06]"
                  />
                  <p className="mt-2 line-clamp-1 text-center text-xs font-semibold text-primary group-hover:underline">
                    {brand.name}
                  </p>
                  <p className="mt-0.5 text-center text-[11px] text-muted-foreground">
                    {productCount(brand.products)}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="pvrd-page !pt-12">
          <SectionHeading
            kicker="New"
            title="Recently Added Products"
            href="/products"
            action="All products"
          />
          <div className={cn(productGridClassName, "mt-6 lg:grid-cols-4")}>
            {pricedFeatured.map((product) => (
              <ProductCard
                key={product.variantId ? `${product.id}:${product.variantId}` : product.id}
                product={product}
                showRates={showRates}
                signedIn={Boolean(account)}
                favourited={product.favourited}
              />
            ))}
          </div>
        </section>

        {pricedLiked.length ? (
          <section className="pvrd-page !pt-4">
            <SectionHeading kicker="Community" title="Most Liked Products" href="/products" action="Browse" />
            <div className={cn(productGridClassName, "mt-6 lg:grid-cols-4")}>
              {pricedLiked.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  showRates={showRates}
                  signedIn={Boolean(account)}
                  favourited={product.favourited}
                />
              ))}
            </div>
          </section>
        ) : null}

        {liveOffers.length ? (
          <section className="pvrd-page !pt-4">
            <NextReleaseFrame title="Public offers">
              <SectionHeading kicker="This month" title="Public offers" />
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {liveOffers.map((offer) => (
                  <div key={offer.id} className="pvrd-card flex flex-col justify-center p-5 sm:p-6">
                    <p className="pvrd-kicker">{offer.type}</p>
                    <h3 className="mt-2 font-heading text-xl font-semibold text-primary">{offer.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {offer.scope}
                      {offer.startAt ? ` · ${formatDate(offer.startAt)}` : ""}
                      {offer.endAt ? ` – ${formatDate(offer.endAt)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </NextReleaseFrame>
          </section>
        ) : null}

        <section className="pvrd-page">
          <div className="pvrd-card relative overflow-hidden">
            <MediaImage
              src="/images/hero/showroom.jpg"
              alt=""
              className="min-h-[240px] sm:min-h-[280px]"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-[#001F3D]/72" />
            <div className="absolute inset-0 flex flex-col justify-center gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-10">
              <div className="max-w-xl text-white">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-lime">
                  Category PDFs
                </span>
                <h2 className="mt-4 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                  Print-ready catalogues for every range.
                </h2>
                <p className="mt-2 text-sm text-white/75">
                  Share with retailers, keep a copy on site, or attach a link to an inquiry.
                </p>
              </div>
              <Button
                render={<Link href="/catalogues" />}
                size="lg"
                className="h-11 bg-lime px-4 text-primary hover:bg-[#8bb52e]"
              >
                <Download data-icon="inline-start" />
                View catalogues
              </Button>
            </div>
          </div>
        </section>
      </main>
    </SiteShell>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-heading text-xl font-semibold text-white">{value}</p>
      <p className="text-white/65">{label}</p>
    </div>
  );
}

function SectionHeading({
  kicker,
  title,
  href,
  action,
}: {
  kicker: string;
  title: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="pvrd-kicker">{kicker}</p>
        <h2 className="mt-2 font-heading text-xl font-semibold text-primary sm:text-3xl">{title}</h2>
      </div>
      {href && action ? (
        <Button variant="ghost" render={<Link href={href} />} className="self-start sm:self-auto">
          {action}
          <ArrowRight data-icon="inline-end" />
        </Button>
      ) : null}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicProduct, relatedPublicProducts } from "@/lib/catalogue";
import { recordProductEvent } from "@/lib/analytics";
import { getUserSession } from "@/lib/auth/session";
import { catalogueRatesVisible } from "@/lib/catalogue/rates";
import { listFavouritedKeys } from "@/lib/favourites/service";
import { productWebPath, productWebUrl } from "@/lib/product-links";
import { ProductCard, productGridClassName } from "@/components/catalogue/product-card";
import { ProductShowcase } from "@/components/catalogue/product-showcase";
import { AppInstallPrompt } from "@/components/catalogue/app-install-prompt";
import { ShareProductButton } from "@/components/catalogue/share-product-button";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await getPublicProduct(id);
  if (!product) return { title: "Product" };

  const title = product.name;
  const description =
    product.description?.trim().slice(0, 160) ||
    `${product.brand ? `${product.brand} · ` : ""}${product.category} at OM PVRD`;
  const image = product.images[0] || product.image;
  const url = productWebUrl(product.id);

  return {
    title,
    description,
    alternates: { canonical: productWebPath(product.id) },
    openGraph: {
      type: "website",
      url,
      title,
      description,
      siteName: "OM PVRD",
      images: image ? [{ url: image, alt: title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : undefined,
    },
    other: {
      "al:ios:url": `ompvrd://product/${product.id}`,
      "al:android:url": `ompvrd://product/${product.id}`,
      "al:web:url": url,
    },
  };
}

export default async function PublicProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ variant?: string }>;
}) {
  const { id } = await params;
  const { variant: variantParam } = await searchParams;
  const [product, account, showRates] = await Promise.all([
    getPublicProduct(id),
    getUserSession(),
    catalogueRatesVisible(),
  ]);
  if (!product) notFound();
  await recordProductEvent("view", [id]);
  const [more, favouritedKeys] = await Promise.all([
    relatedPublicProducts(product.categoryId, product.id),
    account ? listFavouritedKeys(account.id) : Promise.resolve(new Set<string>()),
  ]);
  const categoryLine = product.subcategory
    ? `${product.category} · ${product.subcategory}`
    : product.category;
  const initialVariantId =
    variantParam && product.variants.some((item) => item.id === variantParam) ? variantParam : null;
  const favouritedVariantIds = product.variants
    .filter((item) => item.id && favouritedKeys.has(`${product.id}:${item.id}`))
    .map((item) => item.id!);
  const favourited = favouritedKeys.has(`${product.id}:`);

  return (
    <main className="pvrd-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <Link href="/products" className="hover:text-primary">
            Products
          </Link>
          <span className="mx-2">/</span>
          <Link href={`/products?category=${product.categorySlug}`} className="hover:text-primary">
            {product.category}
          </Link>
          {product.subcategory && product.subcategorySlug ? (
            <>
              <span className="mx-2">/</span>
              <Link
                href={`/products?category=${product.categorySlug}&subcategory=${product.subcategorySlug}`}
                className="hover:text-primary"
              >
                {product.subcategory}
              </Link>
            </>
          ) : null}
        </p>
        <ShareProductButton productId={product.id} name={product.name} />
      </div>

      <AppInstallPrompt productId={product.id} productName={product.name} />

      <ProductShowcase
        productId={product.id}
        baseName={product.baseName}
        parentModelNumber={product.parentModelNumber}
        parentFinish={product.parentFinish}
        parentSize={product.parentSize}
        categoryLine={categoryLine}
        brand={product.brand}
        sku={product.sku}
        mrp={showRates ? product.mrp : 0}
        showRates={showRates}
        description={product.description}
        specs={product.specs.map(({ key, label, value }) => ({
          key,
          label,
          value: String(value),
        }))}
        images={product.images.length > 0 ? product.images : [product.image]}
        variants={product.variants.map((variant) => ({
          ...variant,
          price: null,
          contractorPrice: null,
          consumerPrice: null,
          mrp: showRates ? variant.mrp : "",
        }))}
        initialVariantId={initialVariantId}
        signedIn={Boolean(account)}
        favourited={favourited}
        favouritedVariantIds={favouritedVariantIds}
        outOfStock={product.outOfStock}
      />

      {more.length ? (
        <section className="mt-12">
          <h2 className="font-heading text-xl font-semibold text-primary">You may also like</h2>
          <div className={cn(productGridClassName, "mt-5 lg:grid-cols-3")}>
            {more.map((item) => (
              <ProductCard
                key={item.id}
                product={{
                  id: item.id,
                  name: item.name,
                  brand: item.brand,
                  category: item.category,
                  mrp: showRates ? item.mrp : 0,
                  price: showRates ? item.mrp : 0,
                  image: item.image,
                  sku: item.sku,
                  outOfStock: item.outOfStock,
                }}
                showRates={showRates}
                signedIn={Boolean(account)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

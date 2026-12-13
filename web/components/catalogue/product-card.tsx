import Link from "next/link";
import { formatINR } from "@/lib/format";
import { MediaImage } from "@/components/catalogue/media-image";
import { FavouriteButton } from "@/components/catalogue/favourite-button";
import { cn } from "@/lib/utils";

type ProductCardProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  /** MRP shown on public catalogue cards. */
  price: number;
  mrp: number;
  image: string;
  sku?: string;
  favourited?: boolean;
  variantId?: string | null;
  outOfStock?: boolean;
};

export const productGridClassName = "grid grid-cols-2 items-start gap-x-2.5 gap-y-3.5 sm:items-stretch sm:gap-4";

export function ProductCard({
  product,
  href,
  badge,
  className,
  signedIn = false,
  favourited = false,
  showRates = true,
}: {
  product: ProductCardProduct;
  href?: string;
  trade?: boolean;
  badge?: string;
  className?: string;
  signedIn?: boolean;
  favourited?: boolean;
  showRates?: boolean;
}) {
  const destination =
    href ??
    (product.variantId
      ? `/products/${product.id}?variant=${encodeURIComponent(product.variantId)}`
      : `/products/${product.id}`);
  const amount = product.mrp;
  const skuText = product.sku?.trim() || "";
  const tag = product.category.replace(/[^a-zA-Z0-9]+/g, "");
  const stockBadge = product.outOfStock ? "Out of stock" : badge;

  return (
    <div
      className={cn(
        "pvrd-card group relative flex h-full min-w-0 flex-col max-sm:rounded-lg max-sm:shadow-none max-sm:ring-1 max-sm:ring-[#e6e6e6]",
        className,
      )}
    >
      <Link href={destination} className="flex h-full min-w-0 flex-col">
        <div className="relative">
          <MediaImage
            src={product.image}
            alt={product.name}
            fit="cover"
            className="aspect-square bg-[#f7f8fa] sm:aspect-[5/4] sm:bg-white lg:aspect-[4/3]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
            imageClassName="transition-transform duration-500 group-hover:scale-[1.04]"
          />
          {stockBadge ? (
            <span
              className={cn(
                "absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase sm:top-3 sm:left-3 sm:px-2.5 sm:py-1 sm:text-[11px]",
                product.outOfStock ? "bg-[#3d4f63] text-white" : "bg-lime text-primary",
              )}
            >
              {stockBadge}
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col px-2 pt-2 pb-2.5 sm:hidden">
          <h2 className="line-clamp-2 text-[13px] leading-[1.25] text-[#222]">
            {product.brand ? <span className="font-bold text-primary">{product.brand} </span> : null}
            <span className="font-medium">{product.name}</span>
          </h2>
          <p className="mt-0.5 truncate text-[11px] text-[#8a9199]">{product.category}</p>
          {showRates ? (
            <div className={cn("mt-1.5 flex flex-wrap items-baseline gap-x-0.5 gap-y-0.5", !(tag && skuText) && "pr-11")}>
              <span className="text-[15px] leading-none font-bold text-[#222]">{formatINR(amount)}</span>
              {skuText ? <span className="text-[11px] font-medium text-[#555]">/{skuText}</span> : null}
            </div>
          ) : null}
          {tag && skuText ? (
            <p className="mt-auto truncate pt-1 pr-11 text-[12px] font-semibold text-[#3d4f63]">#{tag}</p>
          ) : null}
        </div>
        <div className="hidden flex-1 flex-col bg-[#001F3D] px-3.5 py-3 sm:flex lg:px-4">
          <p className="truncate text-xs font-medium tracking-[0.12em] text-white/70 uppercase">
            {product.category}
          </p>
          <h2 className="mt-1 line-clamp-2 font-heading text-base leading-snug font-semibold tracking-tight text-white lg:text-lg">
            {product.brand ? <span className="text-lime/90">{product.brand} </span> : null}
            {product.name}
          </h2>
          {showRates ? (
            <div className="mt-auto flex flex-wrap items-baseline gap-x-1 gap-y-0.5 pt-2 pr-11">
              <p className="font-heading text-base font-semibold text-white lg:text-lg">
                {formatINR(amount)}
                {skuText ? <span className="text-xs font-normal text-white/75 lg:text-sm">/{skuText}</span> : null}
              </p>
            </div>
          ) : null}
        </div>
      </Link>
      <FavouriteButton
        productId={product.id}
        variantId={product.variantId}
        signedIn={signedIn}
        initial={favourited}
      />
    </div>
  );
}

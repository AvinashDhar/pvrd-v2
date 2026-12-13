"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatProductDisplayName, variantDisplayName } from "@/lib/catalogue/display-name";
import {
  availableAxisValues,
  hasAmbiguousAxes,
  resolveVariant,
  selectionFromVariant,
  variantAxes,
  variantIdentityKey,
  type CatalogueVariant,
  type VariantAxisKey,
  type VariantSelection,
} from "@/lib/catalogue/variants";
import { formatINR } from "@/lib/format";
import {
  moneyAmount,
  type PriceAudience,
} from "@/lib/pricing";
import { MediaImage } from "@/components/catalogue/media-image";
import { ProductGallery } from "@/components/catalogue/product-gallery";
import { FavouriteButton } from "@/components/catalogue/favourite-button";
import { AddToQuotation } from "@/components/catalogue/add-to-quotation";
import { AccountBenefits } from "@/components/catalogue/account-benefits";
import { cn } from "@/lib/utils";

export function ProductShowcase({
  productId,
  baseName,
  parentModelNumber,
  parentFinish,
  parentSize,
  categoryLine,
  brand,
  sku,
  mrp,
  showRates = true,
  description,
  specs,
  images,
  variants,
  initialVariantId = null,
  signedIn,
  favourited = false,
  favouritedVariantIds = [],
  outOfStock = false,
}: {
  productId: string;
  baseName: string;
  parentModelNumber: string | null;
  parentFinish: string | null;
  parentSize: string | null;
  categoryLine: string;
  brand: string;
  sku: string;
  mrp: number;
  price?: number;
  tradePrice?: number;
  contractorPrice?: number | null;
  consumerPrice?: number | null;
  audience?: PriceAudience;
  trade?: boolean;
  showRates?: boolean;
  description: string | null;
  specs: { key?: string; label: string; value: string }[];
  images: string[];
  variants: CatalogueVariant[];
  initialVariantId?: string | null;
  signedIn: boolean;
  favourited?: boolean;
  favouritedVariantIds?: string[];
  outOfStock?: boolean;
}) {
  const linkedVariant = initialVariantId
    ? variants.find((item) => item.id === initialVariantId) ?? null
    : null;
  const axes = useMemo(() => variantAxes(variants), [variants]);
  const ambiguousAxes = useMemo(() => hasAmbiguousAxes(variants), [variants]);
  const [showParent, setShowParent] = useState(!linkedVariant);
  const [selection, setSelection] = useState<VariantSelection>(() =>
    linkedVariant ? selectionFromVariant(linkedVariant) : {},
  );
  const [selectedKey, setSelectedKey] = useState<string>(() =>
    linkedVariant ? variantIdentityKey(linkedVariant) : "",
  );

  const favouritedVariantSet = useMemo(() => new Set(favouritedVariantIds), [favouritedVariantIds]);

  const selected = useMemo(() => {
    if (showParent || variants.length === 0) return null;
    if (!ambiguousAxes && axes.length > 0) {
      return resolveVariant(variants, selection);
    }
    return variants.find((item) => variantIdentityKey(item) === selectedKey) ?? linkedVariant;
  }, [ambiguousAxes, axes.length, linkedVariant, selectedKey, selection, showParent, variants]);

  const displayName = selected
    ? variantDisplayName(baseName, selected)
    : formatProductDisplayName(baseName, {
        modelNumber: parentModelNumber,
        finish: parentFinish,
        size: parentSize,
      });

  const showMrp = variantMrp(selected, mrp);
  const showSku = selected?.sku?.trim() || selected?.productCode?.trim() || sku.trim() || selected?.unit?.trim() || "";
  const showSpecs = mergeSpecs(specs, selected);
  const showDescription = selected?.description?.trim() || description;

  const variantImages = selected
    ? (selected.images?.filter(Boolean) ?? (selected.image ? [selected.image] : []))
    : [];
  const galleryImages =
    variantImages.length > 0
      ? variantImages
      : images.filter(Boolean);

  const parentName = formatProductDisplayName(baseName, {
    modelNumber: parentModelNumber,
    finish: parentFinish,
    size: parentSize,
  });

  function rememberVariant(variantId: string | null) {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (variantId) url.searchParams.set("variant", variantId);
    else url.searchParams.delete("variant");
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(window.history.state, "", next);
  }

  function chooseParent() {
    setShowParent(true);
    setSelection({});
    setSelectedKey("");
    rememberVariant(null);
  }

  function chooseAxis(key: VariantAxisKey, value: string) {
    setShowParent(false);
    const next = { ...selection, [key]: value };
    const matched = resolveVariant(variants, next, key);
    setSelection(matched ? selectionFromVariant(matched) : next);
    if (matched) {
      setSelectedKey(variantIdentityKey(matched));
      rememberVariant(matched.id ?? null);
    }
  }

  const linkedKey = linkedVariant ? variantIdentityKey(linkedVariant) : "";
  const isCurrentFavourited = selected?.id ? favouritedVariantSet.has(selected.id) : favourited;

  return (
    <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start lg:gap-6">
      <div className="pvrd-card overflow-hidden lg:col-start-2 lg:row-start-1">
        <div className="bg-[#001F3D] px-5 py-5 sm:px-6 sm:py-6">
          <p className="text-xs font-medium tracking-[0.14em] text-white/70 uppercase">{categoryLine}</p>
          <h1
            className="mt-1 font-heading text-2xl leading-tight font-semibold tracking-tight text-white sm:text-3xl"
            data-testid="product-title"
          >
            {displayName}
          </h1>
          <p className="mt-2 text-sm text-lime" data-testid="product-rating">
            Rating coming from customer reviews
          </p>
          {brand ? (
            <p className="mt-1 text-sm text-white/70 sm:text-base" data-testid="product-sku">
              <Link
                href={`/products?brand=${encodeURIComponent(brand)}`}
                className="font-medium text-white/90 underline-offset-4 hover:text-lime hover:underline"
              >
                {brand}
              </Link>
            </p>
          ) : null}
          {outOfStock ? (
            <p className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase">
              Out of stock
            </p>
          ) : null}
          {showRates ? (
            <div className="mt-4 flex flex-wrap items-baseline gap-1">
              <p className="font-heading text-2xl font-semibold text-white sm:text-3xl" data-testid="product-price">
                {formatINR(showMrp)}
                {showSku ? <span className="text-lg font-normal text-white/80 sm:text-xl">/{showSku}</span> : null}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative lg:sticky lg:top-24 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <ProductGallery
          key={selected ? variantIdentityKey(selected) : "parent"}
          images={galleryImages}
          alt={displayName}
        />
        <FavouriteButton
          key={`${productId}:${selected?.id ?? "parent"}`}
          productId={productId}
          variantId={selected?.id}
          signedIn={signedIn}
          initial={isCurrentFavourited}
        />
      </div>

      <div className="pvrd-card flex flex-col overflow-hidden lg:col-start-2 lg:row-start-2">
        <div className="flex flex-1 flex-col px-5 py-5 sm:px-6">
          {variants.length > 0 ? (
            <section aria-labelledby="product-options">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="product-options" className="font-heading text-base font-semibold text-primary">
                  Options
                </h2>
                <p className="text-sm text-muted-foreground">
                  This product and {variants.length} {variants.length === 1 ? "variant" : "variants"}
                </p>
              </div>

              <button
                type="button"
                aria-pressed={showParent}
                onClick={chooseParent}
                className={cn(
                  "mt-4 flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                  showParent
                    ? "border-primary bg-primary/[0.06] ring-2 ring-primary/25"
                    : "border-transparent bg-muted/70 hover:bg-muted",
                )}
              >
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold text-primary sm:text-base">{parentName}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">This product</p>
                </div>
                {showRates ? (
                  <p className="shrink-0 font-heading text-sm font-semibold whitespace-nowrap sm:text-base">
                    {formatINR(mrp)}
                    {sku.trim() ? (
                      <span className="text-xs font-normal text-muted-foreground">/{sku.trim()}</span>
                    ) : null}
                  </p>
                ) : null}
              </button>

              {!ambiguousAxes && axes.length > 0 ? (
                <div className="mt-4 grid gap-4">
                  {axes.map((axis) => {
                    const reachable = new Set(availableAxisValues(variants, selection, axis.key));
                    const current = showParent ? "" : (selection[axis.key] ?? "");
                    return (
                      <div key={axis.key}>
                        <p className="text-sm font-medium text-primary">{axis.label}</p>
                        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={axis.label}>
                          {axis.values.map((value) => {
                            const pressed = Boolean(current) && value === current;
                            const isReachable = reachable.has(value);
                            const candidate = resolveVariant(variants, { ...selection, [axis.key]: value }, axis.key);
                            const isDefault = Boolean(linkedKey) && candidate ? variantIdentityKey(candidate) === linkedKey : false;
                            return (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={pressed}
                                onClick={() => chooseAxis(axis.key, value)}
                                className={cn(
                                  "min-h-10 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                                  pressed
                                    ? "bg-primary text-white"
                                    : isReachable
                                      ? "bg-muted text-primary hover:bg-secondary"
                                      : "border border-dashed border-border bg-muted/50 text-primary/80 hover:bg-secondary",
                                )}
                              >
                                {value}
                                {isDefault ? (
                                  <span className={cn("ml-1.5 text-xs", pressed ? "text-white/80" : "text-muted-foreground")}>
                                    Default
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {variants.map((variant) => {
                    const key = variantIdentityKey(variant);
                    const pressed = selected ? variantIdentityKey(selected) === key : false;
                    const rowMrp = variantMrp(variant, mrp);
                    const rowSku =
                      variant.sku?.trim() ||
                      variant.productCode?.trim() ||
                      sku.trim() ||
                      variant.unit?.trim() ||
                      "";
                    const fallbackSpecs =
                      !variant.finish && !variant.size
                        ? variant.specs
                            .filter((spec) => spec.value && !["finish", "size", "modelNumber"].includes(spec.key))
                            .slice(0, 2)
                            .map((spec) => spec.value)
                        : [];
                    const metaParts = [
                      variant.sku,
                      variant.finish,
                      variant.size,
                      variant.packing,
                      ...fallbackSpecs,
                    ].filter(Boolean);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          aria-pressed={pressed}
                          onClick={() => {
                            setShowParent(false);
                            setSelectedKey(key);
                            setSelection(selectionFromVariant(variant));
                            rememberVariant(variant.id ?? null);
                          }}
                          className={cn(
                            "flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                            pressed
                              ? "border-primary bg-primary/[0.06] ring-2 ring-primary/25"
                              : "border-transparent bg-muted/70 hover:bg-muted",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {variant.image ? (
                              <MediaImage
                                src={variant.image}
                                alt=""
                                sizes="44px"
                                className="size-11 shrink-0 rounded-lg bg-white"
                              />
                            ) : null}
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-sm font-semibold text-primary sm:text-base">
                                {variantDisplayName(baseName, variant)}
                              </p>
                              {metaParts.length > 0 ? (
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {metaParts.join(" · ")}
                                </p>
                              ) : key === linkedKey ? (
                                <p className="mt-0.5 text-xs text-muted-foreground">Default</p>
                              ) : null}
                            </div>
                          </div>
                          {showRates ? (
                            <div className="shrink-0 text-right">
                              <p className="font-heading text-sm font-semibold whitespace-nowrap sm:text-base">
                                {formatINR(rowMrp)}
                                {rowSku ? (
                                  <span className="text-xs font-normal text-muted-foreground">/{rowSku}</span>
                                ) : null}
                              </p>
                            </div>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}

          {showSpecs.length > 0 ? (
            <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", variants.length > 0 && "mt-6")} data-testid="product-specs">
              {showSpecs.map((spec) => (
                <div key={`${spec.key ?? spec.label}-${spec.value}`} className="rounded-2xl bg-muted/70 px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{spec.label}</p>
                  <p className="mt-1 text-base font-semibold">{spec.value}</p>
                </div>
              ))}
            </div>
          ) : null}

          {showDescription ? (
            <div className="mt-6">
              <h2 className="font-heading text-base font-semibold text-primary">Description</h2>
              <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-muted-foreground">{showDescription}</p>
            </div>
          ) : null}

          <div className="mt-6" data-testid="product-reviews">
            <h2 className="font-heading text-base font-semibold text-primary">Customer reviews</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Reviews appear here after customers rate this product in the app.
            </p>
          </div>

          {signedIn ? null : (
            <div className="mt-6">
              <AccountBenefits showActions next={`/products/${productId}`} />
            </div>
          )}

          {outOfStock ? (
            <div className="mt-6 rounded-2xl bg-muted/70 px-5 py-4" data-testid="product-out-of-stock">
              <p className="font-heading text-base font-semibold text-primary">Out of stock</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                This product is unavailable right now. Check back later or browse similar items.
              </p>
            </div>
          ) : signedIn ? (
            <AddToQuotation
              productId={productId}
              returnTo={`/products/${productId}`}
              selectedVariantId={selected?.id ?? ""}
              options={
                variants.length === 0
                  ? []
                  : [
                      { id: "", label: parentName },
                      ...variants.flatMap((variant) =>
                        variant.id
                          ? [
                              {
                                id: variant.id,
                                label: variantDisplayName(baseName, variant) || variant.name,
                              },
                            ]
                          : [],
                      ),
                    ]
              }
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

function variantMrp(selected: CatalogueVariant | null, parentMrp: number) {
  if (!selected) return parentMrp;
  const rawVariantMrp = moneyAmount(selected.mrp);
  const resolved = rawVariantMrp != null && rawVariantMrp > 0 ? rawVariantMrp : null;
  return resolved ?? parentMrp;
}

function mergeSpecs(
  parent: { key?: string; label: string; value: string }[],
  selected: CatalogueVariant | null,
) {
  if (!selected) return parent;
  const map = new Map<string, { key: string; label: string; value: string }>();
  for (const spec of parent) {
    const key = spec.key ?? spec.label;
    map.set(key, { key, label: spec.label, value: String(spec.value) });
  }
  map.delete("finish");
  map.delete("size");
  map.delete("modelNumber");
  map.delete("model");
  map.delete("sku");
  map.delete("productCode");
  for (const spec of selected.specs) {
    map.set(spec.key, { key: spec.key, label: spec.label, value: spec.value });
  }
  if (selected.sku) {
    map.set("sku", { key: "sku", label: "SKU / Product Code", value: selected.sku });
  }
  if (selected.productCode && selected.productCode !== selected.sku) {
    map.set("productCode", { key: "productCode", label: "Product Code", value: selected.productCode });
  }
  return [...map.values()];
}

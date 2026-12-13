import { absoluteUrl, requestAccount } from "@/lib/api/http";
import type { CatalogueAccount } from "@/lib/auth/session";
import { variantDisplayName } from "@/lib/catalogue/display-name";
import { groupVariants, variantRowDetail, variantRowLabel, type CatalogueVariant } from "@/lib/catalogue/variants";
import {
  audienceFromUserType,
  isTradeAccount,
} from "@/lib/pricing";

const privateAttributeKeys = new Set([
  "price",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
]);

type Card = {
  id: string;
  name: string;
  brand: string;
  category: string;
  categorySlug: string;
  subcategory?: string;
  subcategorySlug?: string;
  price: number;
  mrp: number;
  contractorPrice?: number | null;
  consumerPrice?: number | null;
  image: string;
  sku: string;
  productCode?: string;
  baseName?: string;
  parentFinish?: string | null;
  parentSize?: string | null;
  variantId?: string | null;
  outOfStock?: boolean;
  favourited?: boolean;
};

type PresentOptions = {
  showRates?: boolean;
};

export function viewerIsTrade(account: CatalogueAccount | null) {
  return isTradeAccount(account?.userType);
}

export async function catalogueViewer(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return { response: access.response, trade: false };
  return { response: null, trade: viewerIsTrade(access.account) };
}

export function priceLabelForAudience() {
  return "MRP" as const;
}

export function presentCard(
  card: Card,
  _trade: boolean,
  request: Request,
  _userType?: string | null,
  options?: PresentOptions,
) {
  const image = absoluteUrl(request, card.image) ?? card.image;
  const showRates = options?.showRates ?? true;
  return {
    id: card.id,
    name: card.name,
    brand: card.brand,
    category: card.category,
    categorySlug: card.categorySlug,
    subcategory: card.subcategory || "",
    subcategorySlug: card.subcategorySlug || "",
    mrp: showRates ? card.mrp : null,
    price: showRates ? card.mrp : null,
    priceLabel: showRates ? ("MRP" as const) : null,
    discountPercent: 0,
    showRates,
    image,
    sku: card.sku,
    productCode: card.productCode || "",
    variantId: card.variantId ?? null,
    outOfStock: Boolean(card.outOfStock),
    ...(card.favourited !== undefined ? { favourited: Boolean(card.favourited) } : {}),
  };
}

export function presentProduct(
  product: Card & {
    description: string | null;
    specs: { key: string; label: string; value: string }[];
    images?: string[];
    variants: CatalogueVariant[];
    baseName?: string;
    parentModelNumber?: string | null;
    parentFinish?: string | null;
    parentSize?: string | null;
  },
  trade: boolean,
  request: Request,
  userType?: string | null,
  options?: PresentOptions,
) {
  const showRates = options?.showRates ?? true;
  const baseName = product.baseName?.trim() || product.name;
  const specs = product.specs
    .filter((spec) => !privateAttributeKeys.has(spec.key))
    .map(({ label, value }) => ({ label, value }));
  const variantName = (variant: CatalogueVariant) =>
    variantDisplayName(baseName, {
      name: variant.name,
      modelNumber: variant.modelNumber,
      finish: variant.finish,
      size: variant.size,
    });
  const resolveVariantMrp = (variant: CatalogueVariant) => {
    const rawVariantMrp = variant.mrp ? Number(variant.mrp) : NaN;
    const mrpVal = Number.isFinite(rawVariantMrp) && rawVariantMrp > 0 ? rawVariantMrp : product.mrp;
    return {
      mrp: mrpVal,
      selling: mrpVal,
      priceLabel: "MRP" as const,
      discountPercent: 0,
    };
  };
  const variants = product.variants.map((variant) => {
    const variantImages = (
      variant.images && variant.images.length > 0
        ? variant.images
        : variant.image
          ? [variant.image]
          : []
    )
      .map((src) => absoluteUrl(request, src))
      .filter((src): src is string => Boolean(src));
    const image = variantImages[0] ?? null;
    const pricing = resolveVariantMrp(variant);
    return {
      id: variant.id ?? null,
      name: variantName(variant),
      modelNumber: variant.modelNumber,
      finish: variant.finish,
      size: variant.size,
      sku: variant.sku,
      productCode: variant.productCode ?? product.productCode ?? "",
      description: variant.description ?? null,
      image,
      images: variantImages,
      mrp: showRates ? String(pricing.mrp) : null,
      sellingPrice: showRates ? pricing.selling : null,
      priceLabel: showRates ? pricing.priceLabel : null,
      discountPercent: 0,
      points: variant.points,
      packing: variant.packing,
      unit: variant.unit,
      specs: variant.specs,
    };
  });
  const grouped = groupVariants(product.variants);
  const variantGroups = {
    groupBy: grouped.groupBy,
    groups: grouped.groups.map((group) => ({
      label: group.label,
      items: group.items.map((variant) => {
        const variantImages = (
          variant.images && variant.images.length > 0
            ? variant.images
            : variant.image
              ? [variant.image]
              : []
        )
          .map((src) => absoluteUrl(request, src))
          .filter((src): src is string => Boolean(src));
        const image = variantImages[0] ?? null;
        const pricing = resolveVariantMrp(variant);
        return {
          id: variant.id ?? null,
          label: variantRowLabel(variant, grouped.groupBy),
          detail: variantRowDetail(variant, grouped.groupBy),
          name: variantName(variant),
          modelNumber: variant.modelNumber,
          finish: variant.finish,
          size: variant.size,
          sku: variant.sku,
          image,
          images: variantImages,
          mrp: showRates ? String(pricing.mrp) : null,
          sellingPrice: showRates ? pricing.selling : null,
          priceLabel: showRates ? pricing.priceLabel : null,
          discountPercent: 0,
          points: variant.points,
          packing: variant.packing,
          unit: variant.unit,
        };
      }),
    })),
  };
  const images = (product.images?.length ? product.images : [product.image]).map(
    (src) => absoluteUrl(request, src) ?? src,
  );
  return {
    ...presentCard(product, trade, request, userType, options),
    baseName,
    parentModelNumber: product.parentModelNumber ?? null,
    parentFinish: product.parentFinish ?? null,
    parentSize: product.parentSize ?? null,
    description: product.description,
    images,
    specs,
    variants,
    variantGroups,
  };
}

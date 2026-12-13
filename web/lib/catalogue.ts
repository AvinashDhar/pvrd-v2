import { asc, inArray } from "drizzle-orm";
import { formatProductDisplayName, parentFinishSize, variantDisplayName } from "@/lib/catalogue/display-name";
import { buildCardSearchText, filterAndRankSearchCards } from "@/lib/catalogue/search";
import { VARIANT_HIDDEN_SPEC_KEYS } from "@/lib/catalogue/variant-fields";
import { fallbackImage } from "@/lib/media";
import { countProducts, getCategory, getProduct, listProducts, publicCatalogue } from "@/lib/catalogue/queries";
import { type PriceAudience } from "@/lib/pricing";
import { db } from "@/lib/db";
import { productImages, productVariants } from "@/lib/db/schema";

export type PublicSubcategoryNode = {
  id: string;
  slug: string;
  name: string;
  products: number;
  image: string;
  parentId: string | null;
  children: PublicSubcategoryNode[];
};

export async function publicCategories() {
  const { categories } = await publicCatalogue();
  return categories.map((category) => {
    const active = category.subcategories.filter((item) => item.status === "active");
    const byParent = new Map<string | null, typeof active>();
    for (const item of active) {
      const key = item.parentId ?? null;
      const list = byParent.get(key) ?? [];
      list.push(item);
      byParent.set(key, list);
    }
    const toNode = (item: (typeof active)[number]): PublicSubcategoryNode => ({
      id: item.id,
      slug: item.slug,
      name: item.name,
      products: item.productCount,
      image: item.imageUrl || fallbackImage,
      parentId: item.parentId ?? null,
      children: (byParent.get(item.id) ?? []).map(toNode),
    });
    return {
      id: category.id,
      slug: category.slug,
      name: category.name,
      products: category.productCount,
      image: category.imageUrl || fallbackImage,
      status: category.status,
      /** Direct children only for Explore grids. Nested nodes live under `children`. */
      subcategories: (byParent.get(null) ?? []).map(toNode),
      /** Flat active list kept for filters/search (includes nested). */
      allSubcategories: active.map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        products: item.productCount,
        image: item.imageUrl || fallbackImage,
        parentId: item.parentId ?? null,
      })),
    };
  });
}

export const cataloguePageSize = 24;
export const catalogueBatchSize = 100;

const publicList = { status: "active" as const, categoryStatus: "active" as const };

export async function publicProductTotal() {
  return countProducts(publicList);
}

export async function featuredPublicProducts(limit = 8) {
  const rows = await listProducts({ ...publicList, sort: "created", dir: "desc", limit, offset: 0 });
  return expandCardsWithVariants(rows)
    .then((entries) => entries.map((entry) => entry.card).slice(0, limit));
}

export async function pageCatalogue({
  q,
  category,
  subcategory,
  brand,
  sort = "relevance",
  limit,
  offset,
}: {
  q?: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  sort?: "relevance" | "name" | "price-asc" | "price-desc";
  trade?: boolean;
  audience?: PriceAudience;
  limit: number;
  offset: number;
}) {
  const brandQuery = brand?.trim();
  const [categories, brands] = await Promise.all([
    publicCategories(),
    brandQuery ? publicBrands() : Promise.resolve(null),
  ]);
  const match = category
    ? categories.find((item) => item.slug === category || item.name.toLowerCase() === category.toLowerCase())
    : undefined;
  if (category && !match) return { items: [], total: 0 };

  const subcategoryMatch =
    subcategory && match
      ? match.allSubcategories.find(
          (item) => item.slug === subcategory || item.name.toLowerCase() === subcategory.toLowerCase(),
        )
      : undefined;
  if (subcategory && !subcategoryMatch) return { items: [], total: 0 };

  const brandMatch = brandQuery
    ? brands?.find(
        (item) => item.id === brandQuery || item.name.trim().toLowerCase() === brandQuery.toLowerCase(),
      )
    : undefined;
  if (brandQuery && !brandMatch) return { items: [], total: 0 };

  const filters = {
    ...publicList,
    q,
    categoryId: match?.id,
    subcategoryId: subcategoryMatch?.id,
    brandId: brandMatch?.id,
    ...catalogueSort(sort),
  };
  const rows = await listProducts(filters);
  // The product is always its own card. Each variant is an additional card.
  const entries = await expandCardsWithVariants(rows);
  const expanded = q?.trim() ? filterAndRankSearchCards(entries, q, sort) : entries.map((entry) => entry.card);
  if (sort === "name") {
    expanded.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "price-asc" || sort === "price-desc") {
    const dir = sort === "price-asc" ? 1 : -1;
    expanded.sort((a, b) => {
      return (a.mrp - b.mrp) * dir || a.name.localeCompare(b.name);
    });
  }
  const total = expanded.length;
  const items = expanded.slice(offset, offset + limit);
  return { items, total };
}

async function expandCardsWithVariants(
  rows: Awaited<ReturnType<typeof listProducts>>,
) {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [variantRows, imageRows] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, ids))
      .orderBy(asc(productVariants.sortOrder)),
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, ids))
      .orderBy(asc(productImages.sortOrder)),
  ]);

  const variantsByProduct = new Map<string, typeof variantRows>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.productId) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.productId, list);
  }
  const imageByVariant = new Map<string, string>();
  const primaryByProduct = new Map<string, string>();
  const sortedImages = [...imageRows].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder,
  );
  for (const image of sortedImages) {
    if (image.variantId && !imageByVariant.has(image.variantId)) {
      imageByVariant.set(image.variantId, image.url);
    }
    if (!image.variantId && !primaryByProduct.has(image.productId)) {
      primaryByProduct.set(image.productId, image.url);
    }
  }

  return rows.flatMap((row) => {
    const variants = variantsByProduct.get(row.id) ?? [];
    const parentAttrs = (row.attributes ?? null) as Record<string, unknown> | null;
    const parentCard = {
      ...toCard(row),
      variantId: null as string | null,
      image: primaryByProduct.get(row.id) || row.image || fallbackImage,
    };
    const parentEntry = {
      card: parentCard,
      searchText: buildCardSearchText({
        displayName: parentCard.name,
        parentName: row.name,
        brand: row.brandName,
        category: row.categoryName,
        subcategory: row.subcategoryName,
        sku: parentCard.sku,
        productCode: parentCard.productCode,
        description: row.description,
        attributesText: row.attributesText,
        parentAttributes: parentAttrs,
      }),
    };
    const variantEntries = variants.map((variant) => {
      const attrs = (variant.attributes ?? {}) as Record<string, unknown>;
      const attrText = (key: string) => {
        const value = attrs[key];
        if (value == null || value === "") return null;
        const text = String(value).trim();
        return text || null;
      };
      const modelNumber = attrText("modelNumber") ?? attrText("model");
      const sku =
        attrText("sku") ?? attrText("productCode") ?? row.sku ?? attrText("Unit") ?? attrText("unit") ?? "";
      const productCode = attrText("productCode") ?? row.productCode ?? "";
      const mrpAttr = attrText("mrp");
      const mrpRaw = mrpAttr != null ? Number(mrpAttr) : Number(row.mrp);
      const mrp = Number.isFinite(mrpRaw) && mrpRaw > 0 ? mrpRaw : Number(row.mrp);
      const priceRaw =
        variant.price != null && variant.price !== "" ? Number(variant.price) : Number(row.price);
      const price = Number.isFinite(priceRaw) ? priceRaw : Number(row.price);
      const contractorAttr = attrText("contractorPrice");
      const contractorRaw =
        contractorAttr != null
          ? Number(contractorAttr)
          : variant.price != null && variant.price !== ""
            ? price
            : row.contractorPrice != null
              ? Number(row.contractorPrice)
              : null;
      const contractorPrice = contractorRaw != null && Number.isFinite(contractorRaw) ? contractorRaw : null;
      const consumerAttr = attrText("consumerPrice");
      const consumerRaw =
        consumerAttr != null
          ? Number(consumerAttr)
          : mrpAttr != null
            ? mrp
            : row.consumerPrice != null
              ? Number(row.consumerPrice)
              : Number(row.mrp);
      const consumerPrice = Number.isFinite(consumerRaw) ? consumerRaw : mrp;

      const card = {
        id: row.id,
        variantId: variant.id as string | null,
        name: variantDisplayName(row.name, {
          name: variant.name,
          modelNumber,
          finish: variant.finish,
          size: variant.size,
        }),
        brand: row.brandName || "",
        category: row.categoryName,
        categorySlug: row.categorySlug || "",
        subcategory: row.subcategoryName || "",
        subcategorySlug: row.subcategorySlug || "",
        price,
        mrp,
        contractorPrice,
        consumerPrice,
        image: imageByVariant.get(variant.id) || primaryByProduct.get(row.id) || row.image || fallbackImage,
        sku,
        productCode,
        outOfStock: Boolean(row.outOfStock),
      };
      return {
        card,
        searchText: buildCardSearchText({
          displayName: card.name,
          parentName: row.name,
          brand: row.brandName,
          category: row.categoryName,
          subcategory: row.subcategoryName,
          sku,
          productCode,
          description: row.description,
          attributesText: row.attributesText,
          parentAttributes: parentAttrs,
          variantName: variant.name,
          variantFinish: variant.finish,
          variantSize: variant.size,
          variantAttributes: attrs,
        }),
      };
    });
    return [parentEntry, ...variantEntries];
  });
}

export async function relatedPublicProducts(categoryId: string, excludeId: string) {
  const shared = { ...publicList, excludeId, sort: "created", dir: "desc" as const, limit: 3, offset: 0 };
  const sameCategory = await listProducts({ ...shared, categoryId });
  const rows = sameCategory.length ? sameCategory : await listProducts(shared);
  return rows.map(toCard);
}

function catalogueSort(sort: "relevance" | "name" | "price-asc" | "price-desc") {
  if (sort === "name") return { sort: "name", dir: "asc" as const };
  if (sort === "price-asc" || sort === "price-desc") {
    return { sort: "mrp", dir: sort === "price-asc" ? ("asc" as const) : ("desc" as const) };
  }
  return { sort: "created", dir: "desc" as const };
}

export async function publicBrands() {
  const { brands } = await publicCatalogue();
  return brands.map((brand) => ({
    id: brand.id,
    name: brand.name,
    description: brand.description ?? "",
    products: brand.productCount,
    categories: brand.categoryNames,
    image: brand.logoUrl || fallbackImage,
  }));
}


export async function getPublicProduct(id: string) {
  const product = await getProduct(id);
  if (!product || product.status !== "active" || product.categoryStatus !== "active") return null;
  const category = await getCategory(product.categoryId);
  const subcategory =
    product.subcategoryId && category
      ? category.subcategories.find((item) => item.id === product.subcategoryId)
      : null;
  const labelFields = subcategory?.fields?.length ? subcategory.fields : category?.fields ?? [];
  const labels = new Map(
    labelFields.map((field) => [field.key, field.group ? `${field.group} · ${field.label}` : field.label]),
  );
  const parent = parentFinishSize(product.attributes as Record<string, unknown>);
  const variantLabelFields =
    subcategory?.variantFields?.length
      ? subcategory.variantFields
      : category?.variantFields ?? [];
  const variantLabels = new Map(
    variantLabelFields.map((field) => [field.key, field.group ? `${field.group} · ${field.label}` : field.label]),
  );
  for (const field of product.customVariantFields ?? []) {
    variantLabels.set(field.key, field.label);
  }
  return {
    ...toCard({
      ...product,
      brandName: product.brandName,
      categoryName: product.categoryName,
      subcategoryName: product.subcategoryName,
      subcategorySlug: product.subcategorySlug,
      image: product.image,
      attributes: product.attributes as Record<string, unknown>,
    }),
    baseName: product.name,
    parentModelNumber: parent.modelNumber,
    parentFinish: parent.finish,
    parentSize: parent.size,
    categoryId: product.categoryId,
    subcategoryId: product.subcategoryId,
    sku: product.sku || "",
    description: product.description,
    attributes: product.attributes,
    categorySlug: product.categorySlug,
    specs: Object.entries(product.attributes)
      .filter(([key]) => !key.startsWith("_") && !VARIANT_HIDDEN_SPEC_KEYS.has(key))
      .map(([key, value]) => ({
        key,
        label: labels.get(key) ?? key,
        value,
      })),
    images: product.images.map((image) => image.url),
    variants: product.variants.map((variant) => {
      const stored = (variant.attributes ?? {}) as Record<string, unknown>;
      const text = (key: string) => {
        const value = stored[key];
        return value == null || value === "" ? null : String(value);
      };
      const modelNumber = text("modelNumber") ?? text("model");
      const sku = text("sku") ?? text("productCode");
      const specs = Object.entries(stored)
        .filter(([key]) => !key.startsWith("_") && !VARIANT_HIDDEN_SPEC_KEYS.has(key))
        .flatMap(([key, value]) => {
          if (value == null || value === "") return [];
          return [
            {
              key,
              label: variantLabels.get(key) ?? labels.get(key) ?? key,
              value: String(value),
            },
          ];
        });
      if (variant.finish) {
        specs.unshift({ key: "finish", label: variantLabels.get("finish") ?? labels.get("finish") ?? "Finish", value: variant.finish });
      }
      if (variant.size) {
        specs.unshift({ key: "size", label: variantLabels.get("size") ?? labels.get("size") ?? "Size", value: variant.size });
      }
      if (modelNumber) {
        specs.unshift({
          key: "modelNumber",
          label: variantLabels.get("modelNumber") ?? labels.get("modelNumber") ?? "Model Number",
          value: modelNumber,
        });
      }
      const orderedVariantImages = [...(variant.images ?? [])]
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder)
        .map((image) => image.url)
        .filter(Boolean);
      const primaryVariantImage = orderedVariantImages[0] ?? variant.imageUrl ?? null;
      return {
        id: variant.id,
        name: variant.name,
        modelNumber,
        finish: variant.finish,
        size: variant.size,
        sku,
        productCode: text("productCode"),
        description: text("description"),
        price: variant.price,
        contractorPrice: text("contractorPrice"),
        consumerPrice: text("consumerPrice"),
        image: primaryVariantImage,
        images: orderedVariantImages.length > 0 ? orderedVariantImages : primaryVariantImage ? [primaryVariantImage] : [],
        mrp: text("mrp") ?? "",
        points: text("points") ?? (product.points != null ? String(product.points) : ""),
        packing: text("Packing") ?? text("packing"),
        unit: text("Unit") ?? text("unit"),
        specs,
      };
    }),
  };
}

function toCard(product: {
  id: string;
  name: string;
  brandName: string | null;
  categoryName: string;
  subcategoryName?: string | null;
  price: string;
  mrp: string;
  contractorPrice?: string | null;
  consumerPrice?: string | null;
  image: string;
  sku?: string | null;
  productCode?: string | null;
  categorySlug?: string;
  subcategorySlug?: string | null;
  attributes?: Record<string, unknown> | null;
  outOfStock?: boolean | null;
}) {
  const parent = parentFinishSize(product.attributes);
  return {
    id: product.id,
    name: formatProductDisplayName(product.name, {
      modelNumber: parent.modelNumber,
      finish: parent.finish,
      size: parent.size,
    }),
    brand: product.brandName || "",
    category: product.categoryName,
    categorySlug: product.categorySlug || "",
    subcategory: product.subcategoryName || "",
    subcategorySlug: product.subcategorySlug || "",
    price: Number(product.price),
    mrp: Number(product.mrp),
    contractorPrice: product.contractorPrice != null ? Number(product.contractorPrice) : null,
    consumerPrice: product.consumerPrice != null ? Number(product.consumerPrice) : Number(product.mrp),
    image: product.image,
    sku: product.sku || "",
    productCode: product.productCode || "",
    outOfStock: Boolean(product.outOfStock),
  };
}

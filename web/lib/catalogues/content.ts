import { desc, inArray } from "drizzle-orm";
import { formatProductDisplayName, parentFinishSize, variantDisplayName } from "@/lib/catalogue/display-name";
import { rasterizeImage, mapLimited } from "@/lib/catalogues/images";
import { parseCustomVariantFields, type CustomVariantFieldDef } from "@/lib/catalogue/variant-fields";
import type { CategoryField } from "@/lib/categories/field-schemas";
import { getCategory, listProducts } from "@/lib/catalogue/queries";
import { getCompanySettings } from "@/lib/db/company";
import { db } from "@/lib/db";
import { productImages, productVariants } from "@/lib/db/schema";
import { fallbackImage } from "@/lib/media";

/** Already printed elsewhere, or excluded by the client (prices and the long description). */
const hiddenFieldKeys = new Set([
  "brand",
  "brandId",
  "size",
  "finish",
  "model",
  "modelNumber",
  "name",
  "sku",
  "productCode",
  "image",
  "description",
  "attributes",
  "attributesText",
  "attributesList",
  "price",
  "mrp",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
  "category",
  "categoryId",
  "subcategory",
  "subcategoryId",
  "status",
  "outOfStock",
  "extraCategoryIds",
  "launchedAt",
]);

export type CataloguePdfProduct = {
  name: string;
  brand: string;
  sku: string;
  size: string;
  finishes: string;
  price: string;
  outOfStock: boolean;
  description: string;
  features: { label: string; value: string }[];
  variants: {
    name: string;
    sku: string;
    finish: string;
    size: string;
    price: string;
    extras: { label: string; value: string }[];
  }[];
  image: string | null;
};

export type CataloguePdfModel = {
  companyName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  logo: string | null;
  showRates: boolean;
  categoryName: string;
  generatedAt: Date;
  products: CataloguePdfProduct[];
};

export async function buildCataloguePdf(categoryId: string): Promise<{ model: CataloguePdfModel } | { error: string }> {
  const category = await getCategory(categoryId);
  if (!category) return { error: "Category was not found." };

  // Same membership as the public catalogue: active products in this category,
  // including ones attached through an extra category. The PDF does not print prices.
  const rows = await listProducts({
    status: "active",
    categoryId,
    sort: "name",
    dir: "asc",
    ...(category.status === "active" ? { categoryStatus: "active" as const } : {}),
  });

  if (rows.length === 0) {
    return { error: "Add an active product in this category before generating a catalogue." };
  }

  const ids = rows.map((row) => row.id);
  const [imageRows, variantRows, company] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, ids))
      .orderBy(desc(productImages.isPrimary), productImages.sortOrder),
    db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, ids))
      .orderBy(productVariants.sortOrder),
    getCompanySettings(),
  ]);

  const parentImage = new Map<string, string>();
  const variantImage = new Map<string, string>();
  for (const image of imageRows) {
    if (!image.url || image.url === fallbackImage) continue;
    if (image.variantId) {
      if (!variantImage.has(image.variantId)) variantImage.set(image.variantId, image.url);
    } else if (image.productId && !parentImage.has(image.productId)) {
      parentImage.set(image.productId, image.url);
    }
  }

  const variantsByProduct = new Map<string, typeof variantRows>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.productId) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.productId, list);
  }

  const drafts = rows.map((row) => {
    const attributes = Object.fromEntries(
      Object.entries((row.attributes ?? {}) as Record<string, unknown>)
        .filter(([key]) => !key.startsWith("_"))
        .map(([key, value]) => [key, text(value)]),
    );
    const parent = parentFinishSize(attributes);
    const subcategory = row.subcategoryId
      ? category.subcategories.find((item) => item.id === row.subcategoryId)
      : null;
    const customFields = parseCustomVariantFields(
      ((row.attributes ?? {}) as Record<string, unknown>)._customVariantFields,
    );
    const labelFields = [
      ...(subcategory?.fields?.length ? subcategory.fields : category.fields),
      ...(subcategory?.variantFields?.length ? subcategory.variantFields : category.variantFields),
      ...customFields,
    ];
    const labels = fieldLabels(labelFields);
    const orderedKeys = labelFields.map((field) => field.key);
    const productVariantsForRow = variantsByProduct.get(row.id) ?? [];
    const variants = productVariantsForRow.map((variant) => {
      const stored = (variant.attributes ?? {}) as Record<string, unknown>;
      const storedText = Object.fromEntries(
        Object.entries(stored)
          .filter(([key]) => !key.startsWith("_"))
          .map(([key, value]) => [key, text(value)]),
      );
      const modelRaw = stored.modelNumber ?? stored.model;
      const modelNumber = modelRaw == null || modelRaw === "" ? null : String(modelRaw).trim() || null;
      const finish = variant.finish?.trim() || "";
      const size = variant.size?.trim() || "";
      const variantSku = text(stored.sku) || text(stored.productCode) || row.sku?.trim() || "";
      return {
        name: variantDisplayName(row.name, {
          name: variant.name,
          modelNumber,
          finish: finish || null,
          size: size || null,
        }),
        sku: variantSku,
        finish,
        size,
        price: pdfMoney(catalogueMrp(stored.mrp, row.mrp)),
        extras: specEntries(storedText, orderedKeys, labels),
      };
    });
    const finishes = unique([attributes.finish ?? "", ...variants.map((variant) => variant.finish)]);
    const sizes = unique([attributes.size ?? "", ...variants.map((variant) => variant.size)]);
    const sharedExtras = sharedEntries(variants.map((variant) => variant.extras));
    const features = dedupeEntries([...specEntries(attributes, orderedKeys, labels), ...sharedExtras]);
    for (const variant of variants) {
      variant.extras = variant.extras.filter((entry) => !sharedExtras.some((shared) => sameEntry(shared, entry)));
    }
    const imageUrl =
      parentImage.get(row.id) ??
      productVariantsForRow.map((variant) => variantImage.get(variant.id)).find((url): url is string => Boolean(url)) ??
      null;
    return {
      name: formatProductDisplayName(row.name, {
        modelNumber: parent.modelNumber,
        finish: parent.finish,
        size: parent.size,
      }),
      brand: row.brandName?.trim() || "",
      sku: row.sku?.trim() || "",
      size: sizes.slice(0, 4).join(", "),
      finishes: finishes.join(", "),
      price: pdfMoney(catalogueMrp(null, row.mrp)),
      outOfStock: Boolean(row.outOfStock),
      description: "",
      features,
      variants,
      imageUrl,
    };
  });

  const [logo, images] = await Promise.all([
    rasterizeImage(company.logoUrl, 280),
    mapLimited(drafts, 4, (draft) => rasterizeImage(draft.imageUrl, 540)),
  ]);

  return {
    model: {
      companyName: company.companyName,
      tagline: company.tagline,
      email: company.email,
      phone: company.phone,
      website: company.website.replace(/^https?:\/\//, ""),
      address: company.address,
      logo,
      // Printed catalogues never show MRP or any other price.
      showRates: false,
      categoryName: category.name,
      generatedAt: new Date(),
      products: drafts.map((draft, index) => ({
        name: draft.name,
        brand: draft.brand,
        sku: draft.sku,
        size: draft.size,
        finishes: draft.finishes,
        price: draft.price,
        outOfStock: draft.outOfStock,
        description: draft.description,
        features: draft.features,
        variants: draft.variants,
        image: images[index],
      })),
    },
  };
}

function fieldLabels(fields: Array<CategoryField | CustomVariantFieldDef>) {
  const labels = new Map<string, string>();
  for (const field of fields) {
    if (field.type === "image" || hiddenField(field.key) || labels.has(field.key)) continue;
    const group = "group" in field ? field.group : undefined;
    labels.set(field.key, group ? `${group} · ${field.label}` : field.label);
  }
  return labels;
}

function specEntries(source: Record<string, string>, orderedKeys: string[], labels: Map<string, string>) {
  const seen = new Set<string>();
  const entries: { label: string; value: string }[] = [];
  const push = (key: string) => {
    if (seen.has(key) || hiddenField(key)) return;
    seen.add(key);
    const value = source[key]?.trim();
    if (!value) return;
    entries.push({ label: labels.get(key) ?? humanizeKey(key), value });
  };
  for (const key of orderedKeys) push(key);
  for (const key of Object.keys(source).sort()) push(key);
  return entries;
}

function sharedEntries(groups: { label: string; value: string }[][]) {
  if (groups.length === 0) return [];
  return groups[0].filter((entry) => groups.every((group) => group.some((item) => sameEntry(item, entry))));
}

function dedupeEntries(entries: { label: string; value: string }[]) {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = `${entry.label}:${entry.value}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameEntry(left: { label: string; value: string }, right: { label: string; value: string }) {
  return left.label.toLowerCase() === right.label.toLowerCase() && left.value.toLowerCase() === right.value.toLowerCase();
}

function hiddenField(key: string) {
  if (!key || key.startsWith("_")) return true;
  if (hiddenFieldKeys.has(key)) return true;
  return /price|mrp|discount/i.test(key);
}

function humanizeKey(key: string) {
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  return spaced.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** MRP kept only so a later layout can opt in. The PDF does not print it. */
function catalogueMrp(variantValue: unknown, parentMrp: string | null) {
  const raw = text(variantValue).replace(/,/g, "");
  const amount = Number(raw);
  if (raw && Number.isFinite(amount) && amount > 0) return amount;
  const parent = Number(parentMrp ?? 0);
  return Number.isFinite(parent) ? parent : 0;
}

function pdfMoney(value: string | number | null) {
  const amount = Number(value ?? 0);
  const formatted = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Number.isFinite(amount) ? amount : 0,
  );
  return `Rs ${formatted}`;
}

function text(value: unknown) {
  if (value == null) return "";
  return String(value).trim();
}

function unique(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const cleaned = value.trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

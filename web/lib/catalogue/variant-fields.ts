import { finishOptions, type CategoryField, type FieldType } from "@/lib/categories/field-schemas";
import { pricingFieldHelp } from "@/lib/pricing";

export type CustomVariantFieldDef = {
  key: string;
  label: string;
  type: Exclude<FieldType, "image">;
  required?: boolean;
  options?: string[];
};

export const REQUIRED_VARIANT_PRICE_KEYS = new Set([
  "mrp",
  "price",
  "contractorPrice",
  "consumerPrice",
]);

/** Standard product properties available to pre-populate and override on every variant. */
export const CORE_VARIANT_FIELDS: CategoryField[] = [
  { key: "name", label: "Name", type: "text", required: false },
  { key: "finish", label: "Finish", type: "select", required: false, options: finishOptions },
  { key: "size", label: "Size", type: "text", required: false },
  { key: "modelNumber", label: "Model Number", type: "text", required: false },
  { key: "sku", label: "SKU", type: "text", required: false },
  { key: "productCode", label: "Product Code", type: "text", required: false },
  { key: "mrp", label: pricingFieldHelp.mrp.label, type: "number", required: true },
  { key: "price", label: pricingFieldHelp.price.label, type: "number", required: true },
  { key: "contractorPrice", label: pricingFieldHelp.contractorPrice.label, type: "number", required: true },
  { key: "consumerPrice", label: pricingFieldHelp.consumerPrice.label, type: "number", required: true },
  { key: "contractorDiscount", label: "Contractor Discount %", type: "number", required: false },
  { key: "consumerDiscount", label: "Consumer Discount %", type: "number", required: false },
  { key: "points", label: "Points", type: "number", required: false },
  { key: "image", label: "Variant Image", type: "image", required: false },
];

export const VARIANT_IDENTITY_KEYS = new Set([
  "name",
  "sku",
  "productCode",
  "modelNumber",
  "model",
  "finish",
  "size",
]);

export const VARIANT_PRICING_KEYS = new Set([
  "mrp",
  "price",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
  "points",
]);

export const VARIANT_HIDDEN_SPEC_KEYS = new Set([
  "price",
  "mrp",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
  "points",
  "image",
  "name",
  "description",
  "sku",
  "productCode",
  "_copy",
  "_customFields",
]);

const SKIP_FROM_PARENT_SCHEMA = new Set([
  "category",
  "categoryId",
  "subcategory",
  "subcategoryId",
  "brand",
  "brandId",
  "status",
  "outOfStock",
  "extraCategoryIds",
  "description",
  "attributes",
  "attributesText",
  "launchedAt",
]);

/**
 * Merge category/subcategory variant fields, parent product fields, all core product
 * properties (name, finish, size, 4 required pricing tiers, SKU, image, etc.), and any
 * inline custom variant fields into one ordered field list.
 *
 * Description and free-text Attributes stay parent-only and are never repeated per variant.
 * MRP, Trade Price, Contractor Price, and Consumer Price are always required on every variant.
 */
export function buildEffectiveVariantFields(
  schemaFields: CategoryField[],
  schemaVariantFields: CategoryField[],
  customFields: CategoryField[] = [],
): CategoryField[] {
  const byKey = new Map<string, CategoryField>();
  let explicitVariantImageSet = false;

  const register = (field: CategoryField, preserveRequired: boolean) => {
    // All variant image inputs share a single gallery, so collapse every image field to key "image".
    const canonicalKey = field.type === "image" ? "image" : field.key;
    const required = REQUIRED_VARIANT_PRICE_KEYS.has(canonicalKey)
      ? true
      : field.type === "image"
        ? false
        : preserveRequired
          ? Boolean(field.required)
          : false;
    const normalized: CategoryField = { ...field, key: canonicalKey, required };
    const existing = byKey.get(canonicalKey);
    if (!existing) {
      if (field.type === "image" && preserveRequired && field.key === "image") {
        explicitVariantImageSet = true;
      }
      byKey.set(canonicalKey, normalized);
      return;
    }
    if (field.type === "image") {
      if (preserveRequired && field.key === "image" && !explicitVariantImageSet) {
        explicitVariantImageSet = true;
        byKey.set(canonicalKey, normalized);
      }
      return;
    }
    if (preserveRequired || REQUIRED_VARIANT_PRICE_KEYS.has(canonicalKey)) {
      byKey.set(canonicalKey, {
        ...existing,
        ...normalized,
        required: REQUIRED_VARIANT_PRICE_KEYS.has(canonicalKey) ? true : normalized.required,
        options: normalized.options?.length ? normalized.options : existing.options,
      });
    }
  };

  for (const field of schemaVariantFields) {
    if (SKIP_FROM_PARENT_SCHEMA.has(field.key)) continue;
    register(field, true);
  }
  for (const field of schemaFields) {
    if (SKIP_FROM_PARENT_SCHEMA.has(field.key)) continue;
    register(field, false);
  }
  for (const field of CORE_VARIANT_FIELDS) {
    register(field, REQUIRED_VARIANT_PRICE_KEYS.has(field.key));
  }
  for (const field of customFields) {
    if (SKIP_FROM_PARENT_SCHEMA.has(field.key)) continue;
    register(field, true);
  }

  return sortVariantFields([...byKey.values()]);
}

const PREFERRED_ORDER = [
  "name",
  "finish",
  "size",
  "modelNumber",
  "model",
  "sku",
  "productCode",
  "mrp",
  "price",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
  "points",
];

function sortVariantFields(fields: CategoryField[]): CategoryField[] {
  const rank = (field: CategoryField) => {
    if (field.type === "image") return 999;
    const idx = PREFERRED_ORDER.indexOf(field.key);
    return idx >= 0 ? idx : 100;
  };
  return [...fields].sort((a, b) => rank(a) - rank(b));
}

export function groupVariantFields(fields: CategoryField[]) {
  const buckets: Record<"identity" | "pricing" | "details" | "image", CategoryField[]> = {
    identity: [],
    pricing: [],
    details: [],
    image: [],
  };
  for (const field of fields) {
    if (field.type === "image") {
      if (buckets.image.length === 0) buckets.image.push({ ...field, key: "image" });
      continue;
    }
    if (VARIANT_IDENTITY_KEYS.has(field.key)) buckets.identity.push(field);
    else if (VARIANT_PRICING_KEYS.has(field.key)) buckets.pricing.push(field);
    else buckets.details.push(field);
  }
  return (
    [
      { id: "identity", label: "Variant identity", fields: buckets.identity },
      { id: "pricing", label: "Variant pricing & points", fields: buckets.pricing },
      { id: "details", label: "Variant specifications", fields: buckets.details },
      { id: "image", label: "Variant images", fields: buckets.image },
    ] as const
  ).filter((group) => group.fields.length > 0);
}

export function parseCustomVariantFields(raw: unknown): CategoryField[] {
  if (!Array.isArray(raw)) return [];
  const allowed: FieldType[] = ["text", "number", "select", "textarea", "checkbox"];
  const result: CategoryField[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<CategoryField>;
    const key = String(entry.key ?? "").trim();
    const label = String(entry.label ?? "").trim();
    if (!key || !label || seen.has(key) || key.startsWith("_")) continue;
    seen.add(key);
    const type = allowed.includes(entry.type as FieldType) ? (entry.type as FieldType) : "text";
    const options = Array.isArray(entry.options)
      ? entry.options.map((opt) => String(opt).trim()).filter(Boolean)
      : undefined;
    result.push({
      key,
      label,
      type,
      required: Boolean(entry.required),
      ...(options?.length ? { options } : {}),
    });
  }
  return result;
}

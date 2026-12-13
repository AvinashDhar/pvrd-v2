import { BUILTIN_SCHEMA_VERSION, type CategoryField, type FieldType } from "@/lib/categories/field-schemas";

export const fieldTypes: FieldType[] = ["text", "number", "select", "textarea", "image", "checkbox"];

export const lockedFieldKeys = new Set(["name", "mrp"]);

export const starterFields: CategoryField[] = [
  { key: "image", label: "Upload Photo", type: "image", required: true },
  { key: "brand", label: "Brand", type: "select", required: true },
  { key: "name", label: "Product Name", type: "text", required: true },
  { key: "sku", label: "SKU", type: "text", required: false },
  { key: "productCode", label: "Product Code", type: "text", required: false },
  { key: "mrp", label: "MRP", type: "number", required: true },
  { key: "price", label: "Trade price", type: "number", required: true },
  { key: "contractorPrice", label: "Contractor price", type: "number", required: false },
  { key: "consumerPrice", label: "Consumer price", type: "number", required: false },
  { key: "contractorDiscount", label: "Contractor Discount %", type: "number", required: false },
  { key: "consumerDiscount", label: "Consumer Discount %", type: "number", required: false },
  { key: "points", label: "Points", type: "number", required: false },
  { key: "description", label: "Description", type: "textarea", required: false },
];

const lockedFields: CategoryField[] = [
  { key: "name", label: "Product Name", type: "text", required: true },
  { key: "mrp", label: "MRP", type: "number", required: true },
];

export function slugify(value: string) {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "item";
}

export function readFields(value: unknown): CategoryField[] {
  if (Array.isArray(value)) return value as CategoryField[];
  if (value && typeof value === "object" && Array.isArray((value as { fields?: unknown }).fields)) {
    return (value as { fields: CategoryField[] }).fields;
  }
  return [];
}

export function readSchemaVersion(value: unknown) {
  if (value && typeof value === "object" && "schemaVersion" in value) {
    const version = Number((value as { schemaVersion?: unknown }).schemaVersion);
    return Number.isFinite(version) ? version : 0;
  }
  return 0;
}

export function stripDisplayRateSchema(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { schema: value, changed: false };
  const schema = value as Record<string, unknown>;
  if (!("displayRates" in schema) && !("displayFormula" in schema)) {
    return { schema: value, changed: false };
  }
  const next = { ...schema };
  delete next.displayRates;
  delete next.displayFormula;
  return { schema: next, changed: true };
}

export function isSeedDisplayRateDescription(value: string | null | undefined) {
  return Boolean(value?.trim().toLowerCase().startsWith("display rate:"));
}

export { BUILTIN_SCHEMA_VERSION };

export function readVariantFields(value: unknown): CategoryField[] {
  if (!Array.isArray(value)) return [];
  const fields: CategoryField[] = [];
  let seenImage = false;
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const field = item as CategoryField;
    if (field.type !== "image") {
      fields.push(field);
      continue;
    }
    // One gallery per variant. A second image field (for example key "uploadPhoto")
    // is the same photos, so keep a single canonical image field.
    if (seenImage) continue;
    seenImage = true;
    fields.push({ ...field, key: "image" });
  }
  return fields;
}

export function normalizeFields(input: unknown, lockCore = true) {
  if (!Array.isArray(input)) return lockedFields;
  const fields: CategoryField[] = [];
  const seen = new Set<string>();
  let explicitImageSeen = false;

  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<CategoryField>;
    const label = String(raw.label ?? "").trim();
    const type = fieldTypes.includes(raw.type as FieldType) ? (raw.type as FieldType) : "text";
    const rawKey = String(raw.key ?? "").trim() || slugify(label).replace(/-/g, "");
    const key = type === "image" ? "image" : rawKey;
    if (!label || !key) continue;
    const options = Array.isArray(raw.options)
      ? raw.options.map((option) => String(option).trim()).filter(Boolean)
      : [];
    const group = String(raw.group ?? "").trim();
    const normalized: CategoryField = {
      key,
      label,
      type,
      required: Boolean(raw.required),
      ...(options.length > 0 ? { options } : {}),
      ...(raw.copyFromParent ? { copyFromParent: true } : {}),
      ...(group ? { group } : {}),
    };
    if (seen.has(key)) {
      if (type === "image" && rawKey === "image" && !explicitImageSeen) {
        const index = fields.findIndex((field) => field.key === "image");
        if (index >= 0) fields[index] = normalized;
        explicitImageSeen = true;
      }
      continue;
    }
    seen.add(key);
    if (type === "image" && rawKey === "image") explicitImageSeen = true;
    fields.push(normalized);
  }

  if (lockCore) {
    for (const field of lockedFields) {
      if (!seen.has(field.key)) fields.unshift(field);
    }
  }
  return fields;
}

export function fieldChangeError(previous: CategoryField[], next: CategoryField[], stored: Record<string, string[]>) {
  const nextByKey = new Map(next.map((field) => [field.key, field]));
  for (const field of previous) {
    const values = (stored[field.key] ?? []).map((value) => value.trim()).filter(Boolean);
    if (values.length === 0) continue;
    const updated =
      nextByKey.get(field.key) ??
      (field.type === "image" ? next.find((item) => item.type === "image") : undefined);
    const label = updated?.label || field.label;
    if (!updated) return `${label} already has saved values on products in this category, so it cannot be removed.`;
    if (updated.type !== field.type && (field.type === "image" || updated.type === "image" || values.some((value) => !valueFits(updated.type, value)))) {
      return `${label} already has saved values, so it cannot change from ${field.type} to ${updated.type}.`;
    }
  }
  return null;
}

function valueFits(type: FieldType, value: string) {
  if (type === "number") return Number.isFinite(Number(value));
  if (type === "checkbox") return value === "yes";
  if (type === "image") return false;
  return true;
}

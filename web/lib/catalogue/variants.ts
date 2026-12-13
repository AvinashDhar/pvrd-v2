export type CatalogueVariant = {
  id?: string;
  name: string;
  modelNumber: string | null;
  finish: string | null;
  size: string | null;
  sku: string | null;
  productCode?: string | null;
  description?: string | null;
  price: string | null;
  contractorPrice?: string | null;
  consumerPrice?: string | null;
  image: string | null;
  images?: string[];
  mrp: string;
  points: string;
  packing: string | null;
  unit: string | null;
  /** Variant-specific attribute overrides shown on the PDP. */
  specs: { key: string; label: string; value: string }[];
};

export type VariantGroupBy = "finish" | "size" | "none";

export type VariantGroup = {
  label: string;
  items: CatalogueVariant[];
};

export type VariantAxisKey = "modelNumber" | "finish" | "size";

export type VariantAxis = {
  key: VariantAxisKey;
  label: string;
  values: string[];
};

export type VariantSelection = Partial<Record<VariantAxisKey, string | null>>;

const AXIS_LABELS: Record<VariantAxisKey, string> = {
  modelNumber: "Model Number",
  finish: "Finish",
  size: "Size",
};

function clean(value: string | null | undefined) {
  const text = value?.trim();
  return text ? text : null;
}

function unique(values: (string | null)[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function variantAxisValue(variant: CatalogueVariant, key: VariantAxisKey) {
  return clean(variant[key]);
}

/** Axes that actually vary across the variant set (multi-attribute pickers). */
export function variantAxes(variants: CatalogueVariant[]): VariantAxis[] {
  const keys: VariantAxisKey[] = ["modelNumber", "finish", "size"];
  return keys.flatMap((key) => {
    const values = unique(variants.map((variant) => variantAxisValue(variant, key)));
    if (values.length <= 1) return [];
    return [{ key, label: AXIS_LABELS[key], values }];
  });
}

export function selectionFromVariant(variant: CatalogueVariant | null | undefined): VariantSelection {
  if (!variant) return {};
  return {
    modelNumber: variantAxisValue(variant, "modelNumber"),
    finish: variantAxisValue(variant, "finish"),
    size: variantAxisValue(variant, "size"),
  };
}

/** Values still reachable for `axis` given the other selected attributes. */
export function availableAxisValues(
  variants: CatalogueVariant[],
  selection: VariantSelection,
  axis: VariantAxisKey,
) {
  return unique(
    variants
      .filter((variant) =>
        (Object.keys(selection) as VariantAxisKey[]).every((key) => {
          if (key === axis) return true;
          const wanted = clean(selection[key] ?? null);
          if (!wanted) return true;
          return variantAxisValue(variant, key) === wanted;
        }),
      )
      .map((variant) => variantAxisValue(variant, axis)),
  );
}

/**
 * Resolve the concrete variant for a multi-attribute selection.
 * Prefers an exact match on all selected axes; if none exists and `preferredAxis`
 * is provided, prioritizes variants matching `preferredAxis` before scoring other axes.
 */
export function resolveVariant(
  variants: CatalogueVariant[],
  selection: VariantSelection,
  preferredAxis?: VariantAxisKey,
): CatalogueVariant | null {
  if (variants.length === 0) return null;
  const keys = (Object.keys(selection) as VariantAxisKey[]).filter((key) => clean(selection[key] ?? null));
  if (keys.length === 0) return variants[0] ?? null;

  const scored = variants.map((variant, index) => {
    let score = 0;
    let miss = false;
    for (const key of keys) {
      const wanted = clean(selection[key] ?? null);
      const actual = variantAxisValue(variant, key);
      if (!wanted) continue;
      if (actual === wanted) score += 1;
      else miss = true;
    }
    return { variant, index, score, miss };
  });

  const exact = scored.filter((row) => !row.miss && row.score === keys.length);
  if (exact.length) return exact.sort((a, b) => a.index - b.index)[0].variant;

  const preferredValue = preferredAxis ? clean(selection[preferredAxis] ?? null) : null;
  if (preferredAxis && preferredValue) {
    const matchingPreferred = scored
      .filter((row) => variantAxisValue(row.variant, preferredAxis) === preferredValue)
      .sort((a, b) => b.score - a.score || a.index - b.index);
    if (matchingPreferred.length) return matchingPreferred[0].variant;
  }

  const partial = scored.filter((row) => row.score > 0).sort((a, b) => b.score - a.score || a.index - b.index);
  return partial[0]?.variant ?? variants[0] ?? null;
}

/** Pick the shorter choice as the chip row so the list underneath stays a single fact. */
export function groupVariants(variants: CatalogueVariant[]) {
  const finishes = unique(variants.map((variant) => clean(variant.finish)));
  const sizes = unique(variants.map((variant) => clean(variant.size)));
  const groupBy: VariantGroupBy =
    finishes.length > 1 && finishes.length <= Math.max(sizes.length, 1)
      ? "finish"
      : sizes.length > 1 && finishes.length > 1
        ? "size"
        : "none";

  if (groupBy === "none") {
    return { groupBy, groups: [{ label: "Options", items: variants }] satisfies VariantGroup[] };
  }

  const labels = groupBy === "finish" ? finishes : sizes;
  return {
    groupBy,
    groups: labels.map((label) => ({
      label,
      items: variants.filter((variant) => clean(variant[groupBy]) === label),
    })),
  };
}

export function variantRowLabel(variant: CatalogueVariant, groupBy: VariantGroupBy) {
  if (groupBy === "finish") return clean(variant.size) ?? variant.name;
  if (groupBy === "size") return clean(variant.finish) ?? variant.name;
  return clean(variant.size) ?? clean(variant.finish) ?? clean(variant.modelNumber) ?? variant.name;
}

export function variantRowDetail(variant: CatalogueVariant, groupBy: VariantGroupBy) {
  const parts: string[] = [];
  if (groupBy === "none") {
    const model = clean(variant.modelNumber);
    const size = clean(variant.size);
    const finish = clean(variant.finish);
    if (model) parts.push(model);
    if (size && finish) parts.push(finish);
  }
  const packing = clean(variant.packing);
  if (packing) parts.push(packing);
  const points = Number(variant.points);
  if (Number.isFinite(points) && points > 0) parts.push(`${points} pts`);
  return parts.join(" · ");
}

export function variantIdentityKey(variant: CatalogueVariant) {
  return [
    variant.id ?? "",
    variant.modelNumber ?? "",
    variant.finish ?? "",
    variant.size ?? "",
    variant.name,
  ].join("|");
}

/**
 * True when multi-attribute axes (modelNumber/finish/size) cannot uniquely distinguish
 * every variant (for example, variants differ by name, SKU, MRP, weight, or custom fields).
 */
export function hasAmbiguousAxes(variants: CatalogueVariant[]) {
  if (variants.length <= 1) return false;
  if (variantAxes(variants).length === 0) return true;
  const seen = new Set<string>();
  for (const variant of variants) {
    const tuple = [
      clean(variant.modelNumber) ?? "",
      clean(variant.finish) ?? "",
      clean(variant.size) ?? "",
    ].join("|");
    if (seen.has(tuple)) return true;
    seen.add(tuple);
  }
  return false;
}

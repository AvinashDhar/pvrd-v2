/**
 * Multi-attribute variant selection + identity helpers.
 * Run: npx tsx scripts/test-multi-attribute-variants.ts
 */
import { formatProductDisplayName } from "../lib/catalogue/display-name";
import {
  availableAxisValues,
  hasAmbiguousAxes,
  resolveVariant,
  selectionFromVariant,
  variantAxes,
  type CatalogueVariant,
} from "../lib/catalogue/variants";
import {
  buildEffectiveVariantFields,
  groupVariantFields,
  parseCustomVariantFields,
  REQUIRED_VARIANT_PRICE_KEYS,
} from "../lib/catalogue/variant-fields";
import { readVariantFields } from "../lib/catalogue/fields";
import { categorySchemas } from "../lib/categories/field-schemas";

function assert(name: string, ok: boolean, detail = "") {
  if (!ok) {
    console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
    process.exitCode = 1;
    return;
  }
  console.log(`ok ${name}`);
}

function variant(partial: Partial<CatalogueVariant> & Pick<CatalogueVariant, "name">): CatalogueVariant {
  return {
    modelNumber: null,
    finish: null,
    size: null,
    sku: null,
    price: null,
    image: null,
    mrp: "",
    points: "",
    packing: null,
    unit: null,
    specs: [],
    ...partial,
  };
}

const handleVariants: CatalogueVariant[] = [
  variant({
    id: "v1",
    name: "1234 / XYZ / 96mm",
    modelNumber: "1234",
    finish: "XYZ",
    size: '96mm (4")',
    sku: "CH-1234-96",
    price: "180",
    mrp: "220",
    image: "/img/96.jpg",
  }),
  variant({
    id: "v2",
    name: "1234 / XYZ / 160mm",
    modelNumber: "1234",
    finish: "XYZ",
    size: "160mm",
    sku: "CH-1234-160",
    price: "210",
    mrp: "250",
    image: "/img/160.jpg",
  }),
  variant({
    id: "v3",
    name: "1234 / XYZ / 224mm",
    modelNumber: "1234",
    finish: "XYZ",
    size: "224mm",
    sku: "CH-1234-224",
    price: "240",
    mrp: "280",
    image: "/img/224.jpg",
  }),
  variant({
    id: "v4",
    name: "1234 / XYZ / 288mm",
    modelNumber: "1234",
    finish: "XYZ",
    size: "288mm",
    sku: "CH-1234-288",
    price: "270",
    mrp: "310",
    image: "/img/288.jpg",
  }),
];

const axes = variantAxes(handleVariants);
assert("only_size_axis_when_model_finish_fixed", axes.length === 1 && axes[0].key === "size", JSON.stringify(axes));
assert(
  "size_values",
  axes[0].values.join("|") === '96mm (4")|160mm|224mm|288mm',
  axes[0].values.join("|"),
);

const defaultSelection = selectionFromVariant(handleVariants[0]);
assert("default_is_first_variant", defaultSelection.size === '96mm (4")');
assert("resolve_default", resolveVariant(handleVariants, defaultSelection)?.id === "v1");

const selected160 = resolveVariant(handleVariants, { ...defaultSelection, size: "160mm" });
assert("resolve_160", selected160?.id === "v2");
assert("sku_updates", selected160?.sku === "CH-1234-160");
assert("price_updates", selected160?.price === "210");
assert("image_updates", selected160?.image === "/img/160.jpg");
assert(
  "name_updates",
  formatProductDisplayName("Cabinet Handle", {
    modelNumber: selected160?.modelNumber,
    finish: selected160?.finish,
    size: selected160?.size,
  }) === "160mm Cabinet Handle XYZ",
);

const available = availableAxisValues(handleVariants, { modelNumber: "1234", finish: "XYZ" }, "size");
assert("available_sizes", available.length === 4);

const multiFinish = [
  ...handleVariants,
  variant({
    id: "v5",
    name: "1234 / Black / 96mm",
    modelNumber: "1234",
    finish: "Black",
    size: '96mm (4")',
    sku: "CH-1234-96-B",
    price: "190",
    mrp: "230",
  }),
];
const multiAxes = variantAxes(multiFinish);
assert(
  "finish_and_size_axes",
  multiAxes.map((axis) => axis.key).join("|") === "finish|size",
  multiAxes.map((axis) => axis.key).join("|"),
);

const black96 = resolveVariant(multiFinish, { modelNumber: "1234", finish: "Black", size: '96mm (4")' });
assert("resolve_black_96", black96?.id === "v5");

// Diagonal / sparse variant combinations (spec example): clicking a finish or size must switch to it
const diagonalVariants: CatalogueVariant[] = [
  variant({ id: "d1", name: "Cabinet Handle", finish: "XYZ", size: "96mm", mrp: "220", price: "180" }),
  variant({ id: "d2", name: "Cabinet Handle", finish: "Antique", size: "160mm", mrp: "260", price: "210" }),
  variant({ id: "d3", name: "Cabinet Handle", finish: "Rose Gold", size: "224mm", mrp: "300", price: "240" }),
  variant({ id: "d4", name: "Cabinet Handle", finish: "Black", size: "288mm", mrp: "340", price: "270" }),
];
assert(
  "resolve_diagonal_preferred_finish",
  resolveVariant(diagonalVariants, { finish: "Antique", size: "96mm" }, "finish")?.id === "d2",
);
assert(
  "resolve_diagonal_preferred_size",
  resolveVariant(diagonalVariants, { finish: "XYZ", size: "224mm" }, "size")?.id === "d3",
);
assert(
  "resolve_diagonal_preferred_black",
  resolveVariant(diagonalVariants, { finish: "Black", size: "160mm" }, "finish")?.id === "d4",
);

const firstIsRealVariant = handleVariants[0];
assert("first_combination_is_purchasable_variant", Boolean(firstIsRealVariant.id && firstIsRealVariant.price));
assert(
  "default_complete_name",
  formatProductDisplayName("Cabinet Handle", {
    modelNumber: firstIsRealVariant.modelNumber,
    finish: firstIsRealVariant.finish,
    size: firstIsRealVariant.size,
  }) === '96mm (4") Cabinet Handle XYZ',
);

assert("non_ambiguous_axes_for_distinct_sizes", !hasAmbiguousAxes(multiFinish));
assert(
  "ambiguous_axes_when_same_finish_size_differ_by_name_or_mrp",
  hasAmbiguousAxes([
    variant({ id: "a", name: "Heavy Duty", finish: "SS", size: "160mm", mrp: "300" }),
    variant({ id: "b", name: "Light Duty", finish: "SS", size: "160mm", mrp: "220" }),
  ]),
);
assert(
  "ambiguous_axes_when_no_axes_vary",
  hasAmbiguousAxes([
    variant({ id: "a", name: "Option A", mrp: "100" }),
    variant({ id: "b", name: "Option B", mrp: "150" }),
  ]),
);

const effectiveForEmptyVariantSchema = buildEffectiveVariantFields(
  [
    { key: "categoryId", label: "Category", type: "select", required: true },
    { key: "subcategoryId", label: "Subcategory", type: "select", required: false },
    { key: "brand", label: "Brand", type: "select", required: true },
    { key: "status", label: "Status", type: "select", required: true },
    { key: "description", label: "Description", type: "textarea", required: false },
    { key: "attributesText", label: "Attributes", type: "textarea", required: false },
    { key: "weight", label: "Weight", type: "number", required: true },
  ],
  [{ key: "image", label: "Upload Image", type: "image", required: true }],
  parseCustomVariantFields([{ key: "boreSize", label: "Bore Size", type: "text", required: false }]),
);
assert(
  "effective_fields_include_core_finish_size_4_required_prices_exclude_desc_attrs_common",
  [
    "name",
    "finish",
    "size",
    "modelNumber",
    "mrp",
    "price",
    "contractorPrice",
    "consumerPrice",
    "sku",
    "productCode",
    "points",
    "weight",
    "boreSize",
    "image",
  ].every((k) => effectiveForEmptyVariantSchema.some((f) => f.key === k)) &&
    !["categoryId", "subcategoryId", "brand", "status", "description", "attributesText"].some((k) =>
      effectiveForEmptyVariantSchema.some((f) => f.key === k),
    ) &&
    [...REQUIRED_VARIANT_PRICE_KEYS].every(
      (k) => effectiveForEmptyVariantSchema.find((f) => f.key === k)?.required === true,
    ) &&
    effectiveForEmptyVariantSchema.find((f) => f.key === "image")?.required === false,
);

for (const schema of categorySchemas) {
  const fields = buildEffectiveVariantFields(schema.fields, schema.variantFields);
  const hasFinish = fields.some((f) => f.key === "finish");
  const has4RequiredPrices = [...REQUIRED_VARIANT_PRICE_KEYS].every(
    (k) => fields.find((f) => f.key === k)?.required === true,
  );
  const omitsDescAttrs = !fields.some((f) => f.key === "description" || f.key === "attributesText");
  assert(
    `universal_variants_${schema.slug}`,
    hasFinish && has4RequiredPrices && omitsDescAttrs,
    `finish=${hasFinish} prices=${has4RequiredPrices} omitsDesc=${omitsDescAttrs}`,
  );
}
const wardrobeSchema = categorySchemas.find((s) => s.slug === "wardrobe-fittings");
assert(
  "wardrobe_fittings_has_variant_fields_and_finish",
  Boolean(wardrobeSchema && wardrobeSchema.variantFields.length > 0 && wardrobeSchema.variantFields.some((f) => f.key === "finish")),
);
const grouped = groupVariantFields(effectiveForEmptyVariantSchema);
assert(
  "grouped_variant_fields_all_buckets_present",
  grouped.map((g) => g.id).join("|") === "identity|pricing|details|image",
);

const towerboltImages = buildEffectiveVariantFields(
  [
    { key: "image", label: "Upload Photo", type: "image", required: true },
    { key: "weight", label: "Weight", type: "number", required: true },
  ],
  [
    { key: "uploadPhoto", label: "Upload Photo", type: "image", required: false },
    { key: "weight", label: "Weight", type: "text", required: false },
  ],
).filter((field) => field.type === "image");
assert(
  "separate_image_keys_collapse_to_one_variant_gallery",
  towerboltImages.length === 1 && towerboltImages[0]?.key === "image",
);
const storedVariantImages = readVariantFields([
  { key: "name", label: "Size", type: "text", required: true },
  { key: "uploadPhoto", label: "Upload Photo", type: "image", required: false },
  { key: "image", label: "Upload Photo", type: "image", required: true },
]);
assert(
  "stored_variant_schema_keeps_one_image_field",
  storedVariantImages.filter((field) => field.type === "image").length === 1 &&
    storedVariantImages.find((field) => field.type === "image")?.key === "image",
);

if (process.exitCode) {
  console.error("\nMulti-attribute variant tests failed.");
  process.exit(1);
}
console.log("\nAll multi-attribute variant tests passed.");

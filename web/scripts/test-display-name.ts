/**
 * Unit checks for product display naming.
 * Run: npx tsx scripts/test-display-name.ts
 */
import {
  formatProductDisplayName,
  hasDisplayToken,
  parentFinishSize,
  variantDisplayName,
} from "../lib/catalogue/display-name";

function assert(name: string, ok: boolean, detail = "") {
  if (!ok) {
    console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
    process.exitCode = 1;
    return;
  }
  console.log(`ok ${name}`);
}

assert("parent_only", formatProductDisplayName("Cabinet Handle") === "Cabinet Handle");
assert(
  "parent_finish_size",
  formatProductDisplayName("Cabinet Handle", "XYZ", "96mm") === "96mm Cabinet Handle XYZ",
);
assert(
  "parent_finish_only",
  formatProductDisplayName("Cabinet Handle", "Antique", null) === "Cabinet Handle Antique",
);
assert(
  "parent_size_only",
  formatProductDisplayName("Cabinet Handle", "", "160mm") === "160mm Cabinet Handle",
);
assert(
  "skip_empty_finish",
  formatProductDisplayName("Cabinet Handle", "  ", "160mm") === "160mm Cabinet Handle",
);
assert(
  "variant_antique",
  formatProductDisplayName("Cabinet Handle", "Antique", "160mm") === "160mm Cabinet Handle Antique",
);
assert(
  "variant_rose_gold",
  formatProductDisplayName("Cabinet Handle", "Rose Gold", "224mm") === "224mm Cabinet Handle Rose Gold",
);
assert(
  "no_empty_brackets",
  !formatProductDisplayName("Cabinet Handle", null, null).includes("[") &&
    !formatProductDisplayName("Cabinet Handle", "", "").includes("[]"),
);
assert(
  "trim_parent",
  formatProductDisplayName("  Cabinet Handle  ", "Black", "288mm") === "288mm Cabinet Handle Black",
);
assert(
  "avoid_duplicate_finish_size",
  formatProductDisplayName("Cabinet Handle XYZ 96mm", "XYZ", "96mm") === "Cabinet Handle XYZ 96mm",
);
assert(
  "avoid_duplicate_when_reapplied",
  formatProductDisplayName("160mm Cabinet Handle Antique", "Antique", "160mm") ===
    "160mm Cabinet Handle Antique",
);
assert(
  "parent_first_even_with_model_number",
  formatProductDisplayName("Cabinet Handle", {
    modelNumber: "1234",
    finish: "XYZ",
    size: '96mm (4")',
  }) === '96mm (4") Cabinet Handle XYZ',
);
assert(
  "parent_first_when_only_model_number",
  formatProductDisplayName("Cabinet Handle", { modelNumber: "1234" }) === "Cabinet Handle",
);
assert(
  "parts_object_without_model",
  formatProductDisplayName("Cabinet Handle", { finish: "XYZ", size: "160mm" }) ===
    "160mm Cabinet Handle XYZ",
);
assert("has_token_true", hasDisplayToken("96mm Cabinet Handle XYZ", "96mm"));
assert("has_token_false", !hasDisplayToken("Cabinet Handle", "96mm"));
assert(
  "parent_attrs",
  (() => {
    const { finish, size, modelNumber } = parentFinishSize({
      finish: "SS",
      size: '4"',
      packing: "10",
      modelNumber: "AB-1",
    });
    return finish === "SS" && size === '4"' && modelNumber === "AB-1";
  })(),
);
assert(
  "ignore_other_size_keys",
  (() => {
    const { finish, size } = parentFinishSize({ towerBoltSize: "8\"", shadeName: "Grey" });
    return finish == null && size == null;
  })(),
);
assert(
  "variant_display_name_custom_name",
  variantDisplayName("Cabinet Handle", {
    name: "Royal Cabinet Handle",
    modelNumber: "1234",
    finish: "SS",
    size: "160mm",
  }) === "160mm Royal Cabinet Handle SS",
);
assert(
  "variant_display_name_auto_placeholder_falls_back_to_parent",
  variantDisplayName("Cabinet Handle", {
    name: "1234 / SS / 160mm",
    modelNumber: "1234",
    finish: "SS",
    size: "160mm",
  }) === "160mm Cabinet Handle SS",
);
assert(
  "variant_display_name_numbered_placeholder_falls_back",
  variantDisplayName("Door Aldrop", {
    name: "Variant 2",
    finish: "Black Matt",
  }) === "Door Aldrop Black Matt",
);

if (process.exitCode) {
  console.error("\nDisplay name tests failed.");
  process.exit(1);
}
console.log("\nAll display name tests passed.");

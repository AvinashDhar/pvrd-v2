/**
 * Unit checks for variant-aware display-name search.
 * Run: npx tsx scripts/test-search-variants.ts
 */
import assert from "node:assert/strict";
import { variantDisplayName } from "../lib/catalogue/display-name";
import { buildCardSearchText, filterAndRankSearchCards, searchTokens } from "../lib/catalogue/search";

const variants = [
  { id: "v1", finish: "Rose_Gold", size: "96mm", sku: "YD-1298-96-RG" },
  { id: "v2", finish: "Black", size: "96mm", sku: "YD-1298-96-BK" },
  { id: "v3", finish: "Rose_Gold", size: "160mm", sku: "YD-1298-160-RG" },
  { id: "v4", finish: "Black", size: "160mm", sku: "YD-1298-160-BK" },
];

const entries = variants.map((variant) => {
  const name = variantDisplayName("Cabinet Handle 1298 Choco Glossy", {
    finish: variant.finish,
    size: variant.size,
  });
  return {
    card: { id: variant.id, name },
    searchText: buildCardSearchText({
      displayName: name,
      parentName: "Cabinet Handle 1298 Choco Glossy",
      brand: "Yash Desire",
      category: "Cabinet - Handles & Knobs",
      sku: variant.sku,
      variantFinish: variant.finish,
      variantSize: variant.size,
    }),
  };
});

assert.deepEqual(searchTokens("96mm Cabinet Handle 1298 Choco Glossy Rose_Gold"), [
  "96mm",
  "cabinet",
  "handle",
  "1298",
  "choco",
  "glossy",
  "rose_gold",
]);

// 1. Exact composed display name: [Selected Size] [Parent Product Name] [Selected Finish]
const exact = filterAndRankSearchCards(entries, "96mm Cabinet Handle 1298 Choco Glossy Rose_Gold", "relevance");
assert.equal(exact.length, 1);
assert.equal(exact[0]?.id, "v1");
assert.equal(exact[0]?.name, "96mm Cabinet Handle 1298 Choco Glossy Rose_Gold");

// 2. Partial size + finish (must not return v2 or v3 even though one has 96mm and the other has Rose_Gold)
const sizeAndFinish = filterAndRankSearchCards(entries, "96mm Rose_Gold", "relevance");
assert.deepEqual(
  sizeAndFinish.map((c) => c.id),
  ["v1"],
);

// 3. Space-separated finish ("Rose Gold") still matches underscore stored value ("Rose_Gold")
const spacedFinish = filterAndRankSearchCards(entries, "160mm Rose Gold", "relevance");
assert.deepEqual(
  spacedFinish.map((c) => c.id),
  ["v3"],
);

// 4. Parent-level query still returns all variants of that product
const parentOnly = filterAndRankSearchCards(entries, "Cabinet Handle 1298", "relevance");
assert.equal(parentOnly.length, 4);

// 5. Brand + size query
const brandAndSize = filterAndRankSearchCards(entries, "Yash Desire 96mm", "relevance");
assert.deepEqual(
  brandAndSize.map((c) => c.id),
  ["v1", "v2"],
);

console.log("All variant search checks passed.");

const MAX_SEARCH_TOKENS = 12;

const SKIP_SEARCH_ATTRIBUTE_KEYS = new Set([
  "price",
  "contractorPrice",
  "consumerPrice",
  "contractorDiscount",
  "consumerDiscount",
  "mrp",
  "points",
]);

/** Split a search query into unique lowercase whitespace-delimited tokens. */
export function searchTokens(query: string | null | undefined): string[] {
  const raw = query?.trim();
  if (!raw) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of raw.toLowerCase().split(/\s+/)) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    tokens.push(part);
    if (tokens.length >= MAX_SEARCH_TOKENS) break;
  }
  return tokens;
}

function collectAttributeText(attributes: Record<string, unknown> | null | undefined): string[] {
  if (!attributes || typeof attributes !== "object") return [];
  const parts: string[] = [];
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith("_") || SKIP_SEARCH_ATTRIBUTE_KEYS.has(key)) continue;
    if (value == null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      const text = String(value).trim();
      if (text) parts.push(text);
    }
  }
  return parts;
}

/** Build a lowercase haystack covering both the composed display name and underlying product/variant fields. */
export function buildCardSearchText(input: {
  displayName: string;
  parentName: string;
  brand?: string | null;
  category?: string | null;
  subcategory?: string | null;
  sku?: string | null;
  productCode?: string | null;
  description?: string | null;
  attributesText?: string | null;
  parentAttributes?: Record<string, unknown> | null;
  variantName?: string | null;
  variantFinish?: string | null;
  variantSize?: string | null;
  variantAttributes?: Record<string, unknown> | null;
}) {
  return [
    input.displayName,
    input.parentName,
    input.brand,
    input.category,
    input.subcategory,
    input.sku,
    input.productCode,
    input.description,
    input.attributesText,
    ...collectAttributeText(input.parentAttributes),
    input.variantName,
    input.variantFinish,
    input.variantSize,
    ...collectAttributeText(input.variantAttributes),
  ]
    .filter((part): part is string => Boolean(part && String(part).trim()))
    .join(" ")
    .toLowerCase();
}

export function matchesAllTokens(haystack: string, tokens: string[]) {
  if (tokens.length === 0) return true;
  return tokens.every((token) => haystack.includes(token));
}

/**
 * Filter expanded product/variant cards so multi-word queries like
 * "[Selected Size] [Parent Product Name] [Selected Finish]" match only the matching
 * variant cards, and rank exact/strong display-name matches first on relevance sort.
 */
export function filterAndRankSearchCards<T extends { name: string }>(
  entries: { card: T; searchText: string }[],
  query: string | null | undefined,
  sort: "relevance" | "name" | "price-asc" | "price-desc" = "relevance",
): T[] {
  const normalized = query?.trim().toLowerCase() ?? "";
  const tokens = searchTokens(normalized);
  if (tokens.length === 0) return entries.map((entry) => entry.card);

  const matched = entries.filter((entry) => matchesAllTokens(entry.searchText, tokens));
  if (sort !== "relevance") return matched.map((entry) => entry.card);

  return matched
    .map((entry, index) => {
      const lowerName = entry.card.name.toLowerCase();
      const exactPhrase = lowerName.includes(normalized) ? 1 : 0;
      const nameTokenHits = tokens.reduce((hits, token) => hits + (lowerName.includes(token) ? 1 : 0), 0);
      return { card: entry.card, index, exactPhrase, nameTokenHits };
    })
    .sort((a, b) => b.exactPhrase - a.exactPhrase || b.nameTokenHits - a.nameTokenHits || a.index - b.index)
    .map((entry) => entry.card);
}

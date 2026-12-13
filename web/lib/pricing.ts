/** Retailer and carpenter accounts see the dealer rate. Consumers stay on consumer/MRP. */
export function isTradeAccount(userType: string | null | undefined) {
  return userType === "retailer" || userType === "contractor";
}

/** Labels and explanations for stored amounts. Keyed by product field. */
export const pricingFieldHelp = {
  mrp: {
    label: "MRP",
    tooltip: "Printed MRP. Used for strikethrough and discount % display.",
  },
  price: {
    label: "Trade price",
    tooltip: "Dealer rate. Retailers see this when signed in. Loyalty eligibility uses this as the floor.",
  },
  contractorPrice: {
    label: "Contractor price",
    tooltip: "Carpenter/contractor selling price. Falls back to trade price when empty.",
  },
  consumerPrice: {
    label: "Consumer price",
    tooltip: "Price shown to guests and consumers. Falls back to MRP when empty.",
  },
} as const;

export function pricingFieldLabel(key: string, fallback: string) {
  if (key === "mrp" || key === "price" || key === "contractorPrice" || key === "consumerPrice") {
    return pricingFieldHelp[key].label;
  }
  return fallback;
}

export function moneyAmount(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** Round to nearest whole rupee for displayed discounted prices (no paise). */
export function roundRupee(value: number) {
  return Math.round(value);
}

/** Apply a percent discount to a base price and round to whole rupees. */
export function discountedPrice(base: number, discountPercent: number | null | undefined) {
  const pct = moneyAmount(discountPercent) ?? 0;
  return roundRupee(base * (1 - pct / 100));
}

export type PriceAudience = "guest" | "consumer" | "retailer" | "contractor";

export function audienceFromUserType(userType: string | null | undefined): PriceAudience {
  if (userType === "retailer") return "retailer";
  if (userType === "contractor") return "contractor";
  if (userType === "consumer") return "consumer";
  return "guest";
}

export type ProductPriceFields = {
  mrp: number | string;
  price: number | string;
  contractorPrice?: number | string | null;
  consumerPrice?: number | string | null;
};

/**
 * Resolve the selling price for a viewer.
 * Guests/consumers → consumer price (fallback MRP).
 * Retailers → trade price.
 * Contractors → contractor price (fallback trade).
 */
export function resolveSellingPrice(product: ProductPriceFields, audience: PriceAudience) {
  const mrp = moneyAmount(product.mrp) ?? 0;
  const trade = moneyAmount(product.price) ?? mrp;
  const contractor = moneyAmount(product.contractorPrice) ?? trade;
  const consumer = moneyAmount(product.consumerPrice) ?? mrp;

  if (audience === "retailer") return trade;
  if (audience === "contractor") return contractor;
  return consumer;
}

/** Discount % vs MRP for display (strikethrough + badge). */
export function discountPercentAgainstMrp(mrp: number, selling: number) {
  if (mrp <= 0 || selling >= mrp) return 0;
  return Math.round(((mrp - selling) / mrp) * 100);
}

/** Loyalty eligibility: quoted selling rate must be >= trade price for that product. */
export function isLoyaltyEligible(sellingRate: number, tradePrice: number) {
  return sellingRate >= tradePrice;
}

/** Same-site path to return to after sign-in. Rejects other hosts and auth screens. */
export function catalogueReturnPath(value: FormDataEntryValue | string | null | undefined) {
  const raw = String(value ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("://")) return null;
  let url: URL;
  try {
    url = new URL(raw, "http://pvrd.local");
  } catch {
    return null;
  }
  if (url.origin !== "http://pvrd.local") return null;
  const path = decodeURIComponent(url.pathname);
  if (path.startsWith("//") || path.includes("\\")) return null;
  if (path.startsWith("/login") || path.startsWith("/signup") || path.startsWith("/admin") || path.startsWith("/api")) {
    return null;
  }
  return `${url.pathname}${url.search}`;
}

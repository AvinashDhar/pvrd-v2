"use server";

import { getUserSession } from "@/lib/auth/session";
import { catalogueBatchSize, pageCatalogue } from "@/lib/catalogue";
import { getCompanySettings } from "@/lib/db/company";
import { listFavouritedKeys } from "@/lib/favourites/service";
import { audienceFromUserType, isTradeAccount } from "@/lib/pricing";

export async function loadCatalogueBatch(input: {
  q?: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  sort: "relevance" | "name" | "price-asc" | "price-desc";
  offset: number;
}) {
  const [account, settings] = await Promise.all([getUserSession(), getCompanySettings()]);
  const audience = audienceFromUserType(account?.userType);
  const [page, favouritedKeys] = await Promise.all([
    pageCatalogue({
      q: input.q,
      category: input.category,
      subcategory: input.subcategory,
      brand: input.brand,
      sort: input.sort,
      trade: isTradeAccount(account?.userType),
      audience,
      limit: catalogueBatchSize,
      offset: Math.max(0, input.offset),
    }),
    account ? listFavouritedKeys(account.id) : Promise.resolve(new Set<string>()),
  ]);
  return {
    ...page,
    showRates: settings.showRates,
    items: page.items.map((item) => ({
      ...item,
      price: item.mrp,
      contractorPrice: null,
      consumerPrice: null,
      favourited: favouritedKeys.has(`${item.id}:${item.variantId ?? ""}`),
    })),
  };
}

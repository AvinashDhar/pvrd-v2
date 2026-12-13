"use server";

import { getUserSession } from "@/lib/auth/session";
import { catalogueBatchSize, pageCatalogue } from "@/lib/catalogue";
import { catalogueRatesVisible, publicCatalogueSort } from "@/lib/catalogue/rates";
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
  const [account, showRates] = await Promise.all([getUserSession(), catalogueRatesVisible()]);
  const audience = audienceFromUserType(account?.userType);
  const [page, favouritedKeys] = await Promise.all([
    pageCatalogue({
      q: input.q,
      category: input.category,
      subcategory: input.subcategory,
      brand: input.brand,
      sort: publicCatalogueSort(input.sort, showRates),
      trade: isTradeAccount(account?.userType),
      audience,
      limit: catalogueBatchSize,
      offset: Math.max(0, input.offset),
    }),
    account ? listFavouritedKeys(account.id) : Promise.resolve(new Set<string>()),
  ]);
  return {
    ...page,
    showRates,
    items: page.items.map((item) => ({
      ...item,
      mrp: showRates ? item.mrp : 0,
      price: showRates ? item.mrp : 0,
      contractorPrice: null,
      consumerPrice: null,
      favourited: favouritedKeys.has(`${item.id}:${item.variantId ?? ""}`),
    })),
  };
}

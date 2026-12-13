import { NextResponse } from "next/server";
import { absoluteUrl, requestAccount } from "@/lib/api/http";
import { catalogueViewer } from "@/lib/api/present";
import { catalogueRatesVisible } from "@/lib/catalogue/rates";
import { listFavouritedKeys, listMostLiked } from "@/lib/favourites/service";
import { audienceFromUserType, moneyAmount } from "@/lib/pricing";

export async function GET(request: Request) {
  const viewer = await catalogueViewer(request);
  if (viewer.response) return viewer.response;

  const access = await requestAccount(request);
  const audience = audienceFromUserType(access.account?.userType);
  const url = new URL(request.url);
  const limit = Math.min(24, Math.max(1, Number(url.searchParams.get("limit")) || 12));
  const [rows, favouritedKeys, showRates] = await Promise.all([
    listMostLiked(limit),
    access.account ? listFavouritedKeys(access.account.id) : Promise.resolve(new Set<string>()),
    catalogueRatesVisible(request),
  ]);

  return NextResponse.json({
    data: rows.map((row) => {
      const mrp = moneyAmount(row.mrp) ?? 0;
      return {
        id: row.id,
        name: row.name,
        brand: row.brandName ?? "",
        sku: row.sku ?? "",
        category: row.categoryName,
        categorySlug: row.categorySlug,
        mrp: showRates ? mrp : null,
        price: showRates ? mrp : null,
        priceLabel: showRates ? ("MRP" as const) : null,
        showRates,
        favouriteCount: row.favouriteCount,
        favourited: favouritedKeys.has(`${row.id}:`),
        outOfStock: Boolean(row.outOfStock),
        image: absoluteUrl(request, row.image ?? "") ?? row.image,
      };
    }),
    showRates,
    trade: viewer.trade,
    audience,
  });
}

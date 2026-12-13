import { NextResponse } from "next/server";
import { apiError, requestAccount } from "@/lib/api/http";
import { catalogueViewer, presentCard, presentProduct } from "@/lib/api/present";
import { recordProductEvent } from "@/lib/analytics";
import { getPublicProduct, relatedPublicProducts } from "@/lib/catalogue";
import { getCompanySettings } from "@/lib/db/company";
import { listFavouritedKeys } from "@/lib/favourites/service";
import { audienceFromUserType } from "@/lib/pricing";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await catalogueViewer(request);
  if (viewer.response) return viewer.response;
  const access = await requestAccount(request);
  const audience = audienceFromUserType(access.account?.userType);

  const { id } = await context.params;
  const product = await getPublicProduct(id);
  if (!product) return apiError("Product not found.", 404);

  await recordProductEvent("view", [id]);
  const [more, favouritedKeys, settings] = await Promise.all([
    relatedPublicProducts(product.categoryId, product.id),
    access.account ? listFavouritedKeys(access.account.id) : Promise.resolve(new Set<string>()),
    getCompanySettings(),
  ]);
  const favouritedVariantIds = product.variants
    .filter((item) => item.id && favouritedKeys.has(`${product.id}:${item.id}`))
    .map((item) => item.id!);
  const favourited = favouritedKeys.has(`${product.id}:`);

  return NextResponse.json({
    data: {
      ...presentProduct(product, viewer.trade, request, access.account?.userType, { showRates: settings.showRates }),
      favourited,
      favouritedVariantIds,
      related: more.map((item) =>
        presentCard(
          {
            ...item,
            favourited: favouritedKeys.has(`${item.id}:`),
          },
          viewer.trade,
          request,
          access.account?.userType,
          { showRates: settings.showRates },
        ),
      ),
    },
    showRates: settings.showRates,
    trade: viewer.trade,
    audience,
  });
}

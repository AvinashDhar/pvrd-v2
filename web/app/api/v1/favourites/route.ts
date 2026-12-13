import { NextResponse } from "next/server";
import { absoluteUrl, requestAccount } from "@/lib/api/http";
import { getCompanySettings } from "@/lib/db/company";
import { listUserFavourites, toggleFavourite } from "@/lib/favourites/service";
import { audienceFromUserType, moneyAmount } from "@/lib/pricing";

export async function GET(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return access.response;
  if (!access.account) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const audience = audienceFromUserType(access.account.userType);
  const [rows, settings] = await Promise.all([
    listUserFavourites(access.account.id),
    getCompanySettings(),
  ]);
  return NextResponse.json({
    data: rows.map((row) => {
      const mrp = moneyAmount(row.mrp) ?? 0;
      return {
        ...row,
        brandName: row.brandName || "",
        image: absoluteUrl(request, row.image ?? "") ?? row.image,
        mrp: settings.showRates ? mrp : null,
        price: settings.showRates ? mrp : null,
        contractorPrice: null,
        consumerPrice: null,
        priceLabel: settings.showRates ? ("MRP" as const) : null,
        showRates: settings.showRates,
      };
    }),
    showRates: settings.showRates,
    audience,
  });
}

export async function POST(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return access.response;
  if (!access.account) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { productId?: string; variantId?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const productId = String(body.productId ?? "").trim();
  if (!productId) return NextResponse.json({ error: "productId is required." }, { status: 400 });

  const result = await toggleFavourite({
    userId: access.account.id,
    productId,
    variantId: body.variantId ?? null,
  });
  return NextResponse.json(result);
}

import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import { catalogueUserSummary, createCatalogueUser, getCatalogueUser, listCatalogueUsers } from "@/lib/admin/catalogue-users";

export async function GET(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const url = new URL(request.url);
  const [data, summary] = await Promise.all([
    listCatalogueUsers({
      q: url.searchParams.get("q") ?? "",
      type: url.searchParams.get("type") ?? "",
      status: url.searchParams.get("status") ?? "",
    }),
    catalogueUserSummary(),
  ]);
  return NextResponse.json({ data, summary });
}

export async function POST(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid JSON body.", 400);
  const result = await createCatalogueUser(body as Record<string, string>, access.admin.id);
  if ("error" in result) return apiError(result.error, 400, result.field);
  const user = await getCatalogueUser(result.userId);
  return NextResponse.json({ data: user ?? { id: result.userId } });
}

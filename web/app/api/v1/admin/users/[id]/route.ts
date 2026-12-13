import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import { deleteCatalogueUserRecord, getCatalogueUser, setCatalogueUserStatus, updateCatalogueUser } from "@/lib/admin/catalogue-users";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const user = await getCatalogueUser(id);
  if (!user) return apiError("That user is no longer available.", 404);
  return NextResponse.json({ data: user });
}

export async function PATCH(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid JSON body.", 400);
  const fields = body as Record<string, unknown>;

  if (typeof fields.status === "string") {
    const result = await setCatalogueUserStatus(id, fields.status, String(fields.reason ?? ""));
    if ("error" in result) return apiError(result.error, 400, result.field);
    const user = await getCatalogueUser(id);
    return NextResponse.json({ data: user, message: result.message });
  }

  const result = await updateCatalogueUser(id, fields);
  if ("error" in result) return apiError(result.error, 400, result.field);
  const user = await getCatalogueUser(id);
  return NextResponse.json({ data: user, message: fields.password ? "Profile saved. They need to sign in again." : "Profile saved." });
}

export async function DELETE(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const result = await deleteCatalogueUserRecord(id);
  if ("error" in result) return apiError(result.error, 404);
  return NextResponse.json({ data: { id } });
}

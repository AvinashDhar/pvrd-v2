import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import { deleteSalesOrder, editSalesOrder, formatOrderWhatsAppSummary, getSalesOrder } from "@/lib/orders/sales-orders";
import { salesOrderUnits, type SalesOrderSnapshotLine } from "@/lib/db/schema";

type Params = { params: Promise<{ id: string }> };

function lineImage(value: unknown) {
  if (typeof value !== "string") return null;
  const image = value.trim();
  if (!/^https?:\/\//i.test(image) || image.length > 500) return null;
  return image;
}

function parseLines(raw: unknown): SalesOrderSnapshotLine[] | null {
  if (!Array.isArray(raw)) return null;
  const lines: SalesOrderSnapshotLine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const particular = String(row.particular ?? "").trim();
    if (!particular) continue;
    const unit = String(row.unit ?? "Pcs").trim();
    lines.push({
      productId: row.productId ? String(row.productId) : null,
      variantId: row.variantId ? String(row.variantId) : null,
      image: lineImage(row.image),
      isManual: Boolean(row.isManual) || !row.productId,
      particular,
      quantity: String(row.quantity ?? "1"),
      unit: salesOrderUnits.includes(unit as (typeof salesOrderUnits)[number]) ? unit : "Pcs",
      quotedRate: row.quotedRate != null && row.quotedRate !== "" ? String(row.quotedRate) : null,
    });
  }
  return lines;
}

export async function GET(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const order = await getSalesOrder(id);
  if (!order) return apiError("Order not found.", 404);
  return NextResponse.json({
    data: {
      ...order,
      whatsappText: formatOrderWhatsAppSummary(order),
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(formatOrderWhatsAppSummary(order))}`,
    },
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const removed = await deleteSalesOrder(id);
  if (!removed) return apiError("Order not found.", 404);
  return NextResponse.json({ data: removed });
}

export async function PATCH(request: Request, { params }: Params) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid JSON body.", 400);
  const lines = parseLines((body as Record<string, unknown>).lines);
  if (!lines || lines.length === 0) return apiError("Add at least one order line.", 400, "lines");

  const result = await editSalesOrder(id, {
    customerName: String((body as Record<string, unknown>).customerName ?? "").trim(),
    customerMobile: String((body as Record<string, unknown>).customerMobile ?? "").trim(),
    customerAddress: String((body as Record<string, unknown>).customerAddress ?? "").trim() || null,
    remarks: String((body as Record<string, unknown>).remarks ?? "").trim() || null,
    lines,
  });
  if (!result || "error" in result) return apiError(result?.error || "Order not found.", 404);
  return NextResponse.json({
    data: {
      id: result.id,
      reference: result.reference,
      isEdited: result.isEdited,
      whatsappText: formatOrderWhatsAppSummary(result),
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(formatOrderWhatsAppSummary(result))}`,
    },
  });
}

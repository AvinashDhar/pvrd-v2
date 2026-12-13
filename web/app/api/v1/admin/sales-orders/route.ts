import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import {
  createSalesOrder,
  ensureBasicCustomer,
  formatOrderWhatsAppSummary,
  listSalesOrders,
  type SalesOrderSnapshotLine,
} from "@/lib/orders/sales-orders";
import { salesOrderUnits } from "@/lib/db/schema";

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
    const quantity = String(row.quantity ?? "").trim() || "1";
    const unit = String(row.unit ?? "Pcs").trim();
    if (!particular) continue;
    if (!salesOrderUnits.includes(unit as (typeof salesOrderUnits)[number]) && unit !== "Pcs") {
      // allow listed units; default already Pcs
    }
    lines.push({
      productId: row.productId ? String(row.productId) : null,
      variantId: row.variantId ? String(row.variantId) : null,
      image: lineImage(row.image),
      isManual: Boolean(row.isManual) || !row.productId,
      particular,
      quantity,
      unit: salesOrderUnits.includes(unit as (typeof salesOrderUnits)[number]) ? unit : "Pcs",
      quotedRate: row.quotedRate != null && row.quotedRate !== "" ? String(row.quotedRate) : null,
    });
  }
  return lines;
}

export async function GET(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const rows = await listSalesOrders({ limit: 80, q });
  return NextResponse.json({
    data: rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      customerName: row.customerName,
      customerMobile: row.customerMobile,
      isEdited: row.isEdited,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid JSON body.", 400);

  const customerName = String((body as Record<string, unknown>).customerName ?? "").trim();
  const customerMobile = String((body as Record<string, unknown>).customerMobile ?? "").trim();
  const customerAddress = String((body as Record<string, unknown>).customerAddress ?? "").trim() || null;
  const remarks = String((body as Record<string, unknown>).remarks ?? "").trim() || null;
  const lines = parseLines((body as Record<string, unknown>).lines);
  if (customerName.length < 2) return apiError("Enter the customer name.", 400, "customerName");
  if (customerMobile.replace(/\D/g, "").length < 10) return apiError("Enter a valid mobile number.", 400, "customerMobile");
  if (!lines || lines.length === 0) return apiError("Add at least one order line.", 400, "lines");

  const customer = await ensureBasicCustomer({
    name: customerName,
    mobile: customerMobile,
    createdByAdminId: access.admin.id,
  });

  const order = await createSalesOrder({
    customerId: customer.id,
    customerName,
    customerMobile,
    customerAddress,
    createdByAdminId: access.admin.id,
    createdByName: access.admin.name,
    remarks,
    lines,
  });
  if (!order) return apiError("Order could not be saved.", 500);

  return NextResponse.json({
    data: {
      id: order.id,
      reference: order.reference,
      isEdited: order.isEdited,
      whatsappText: formatOrderWhatsAppSummary(order),
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(formatOrderWhatsAppSummary(order))}`,
    },
  });
}

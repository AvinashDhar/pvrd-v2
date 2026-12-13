"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/session";
import { formError, type FormState } from "@/lib/forms";
import { flash } from "@/lib/flash";
import {
  createSalesOrder,
  deleteSalesOrder,
  editSalesOrder,
  ensureBasicCustomer,
  findCustomerByMobile,
} from "@/lib/orders/sales-orders";
import { salesOrderUnits, type SalesOrderSnapshotLine, type SalesOrderUnit } from "@/lib/db/schema";

async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  return session;
}

function parseLines(raw: string): SalesOrderSnapshotLine[] | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Order lines are invalid." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Add at least one product or manual line." };
  }

  const lines: SalesOrderSnapshotLine[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const particular = String(row.particular ?? "").trim();
    const quantity = String(row.quantity ?? "").trim();
    const unit = String(row.unit ?? "Pcs").trim();
    const quotedRateRaw = row.quotedRate == null || row.quotedRate === "" ? null : String(row.quotedRate).trim();
    if (!particular) return { error: "Each line needs a particular / product name." };
    if (!quantity || Number(quantity) <= 0) return { error: "Each line needs a quantity greater than zero." };
    if (!salesOrderUnits.includes(unit as SalesOrderUnit)) {
      return { error: `Unit must be one of ${salesOrderUnits.join(", ")}.` };
    }
    if (quotedRateRaw != null && Number.isNaN(Number(quotedRateRaw))) {
      return { error: "Quoted rate must be a number." };
    }
    lines.push({
      productId: row.productId ? String(row.productId) : null,
      variantId: row.variantId ? String(row.variantId) : null,
      isManual: Boolean(row.isManual) || !row.productId,
      particular,
      quantity,
      unit,
      quotedRate: quotedRateRaw,
    });
  }
  if (lines.length === 0) return { error: "Add at least one product or manual line." };
  return lines;
}

export async function lookupCustomerByMobileAction(mobile: string) {
  await requireAdmin();
  const customer = await findCustomerByMobile(mobile);
  if (!customer) return { found: false as const };
  return {
    found: true as const,
    id: customer.id,
    name: customer.name,
    mobile: customer.mobile,
    address: [customer.addressLine1, customer.addressLine2, customer.city, customer.state, customer.pinCode]
      .filter(Boolean)
      .join(", "),
  };
}

export async function deleteSalesOrderAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("orderId") ?? "").trim();
  const removed = await deleteSalesOrder(id);
  if (!removed) return { error: "That order is no longer in the sales book." };
  revalidatePath("/admin/orders");
  await flash("success", `${removed.reference} deleted.`);
  redirect("/admin/orders");
}

export async function saveSalesOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const customerName = String(formData.get("customerName") ?? "").trim();
  const customerMobile = String(formData.get("customerMobile") ?? "").trim();
  const customerAddress = String(formData.get("customerAddress") ?? "").trim() || null;
  const remarks = String(formData.get("remarks") ?? "").trim() || null;
  const linesResult = parseLines(String(formData.get("linesJson") ?? "[]"));
  if ("error" in linesResult) return formError(linesResult.error);

  if (!customerName) return formError("Customer name is required.", "customerName");
  if (!customerMobile) return formError("Customer mobile is required.", "customerMobile");

  const customer = await ensureBasicCustomer({
    name: customerName,
    mobile: customerMobile,
    createdByAdminId: session.id,
  });

  if (orderId) {
    const updated = await editSalesOrder(orderId, {
      customerName,
      customerMobile,
      customerAddress,
      remarks,
      lines: linesResult,
    });
    if (!updated || "error" in updated) {
      return formError(typeof updated === "object" && updated && "error" in updated ? String(updated.error) : "Could not update order.");
    }
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${orderId}`);
    redirect(`/admin/orders/${orderId}`);
  }

  const created = await createSalesOrder({
    customerId: customer.id,
    customerName,
    customerMobile,
    customerAddress,
    createdByAdminId: session.id,
    createdByName: session.name,
    remarks,
    lines: linesResult,
  });
  if (!created) return formError("Could not save the order.");
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${created.id}`);
}

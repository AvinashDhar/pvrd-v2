import { NextResponse } from "next/server";
import { apiError, readPayload } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import { ensureBasicCustomer, findCustomerByMobile } from "@/lib/orders/sales-orders";

export async function GET(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const mobile = new URL(request.url).searchParams.get("mobile") ?? "";
  if (!mobile.trim()) return apiError("Provide a mobile query.", 400, "mobile");
  const customer = await findCustomerByMobile(mobile);
  if (!customer) return NextResponse.json({ data: null });
  return NextResponse.json({
    data: {
      id: customer.id,
      name: customer.name,
      mobile: customer.mobile,
      address: [customer.addressLine1, customer.addressLine2, customer.city, customer.state, customer.pinCode]
        .filter(Boolean)
        .join(", "),
      city: customer.city,
      state: customer.state,
      pinCode: customer.pinCode,
    },
  });
}

export async function POST(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);
  const payload = await readPayload(request);
  if (payload.error) return apiError(payload.error, 400, payload.field);
  const name = (payload.fields.name ?? "").trim();
  const mobile = (payload.fields.mobile ?? "").trim();
  if (name.length < 2) return apiError("Enter the customer name.", 400, "name");
  if (mobile.replace(/\D/g, "").length < 10) return apiError("Enter a valid mobile number.", 400, "mobile");

  const existing = await findCustomerByMobile(mobile);
  const customer = await ensureBasicCustomer({
    name,
    mobile,
    createdByAdminId: access.admin.id,
  });
  return NextResponse.json({
    data: {
      id: customer.id,
      name: customer.name,
      mobile: customer.mobile,
      existing: Boolean(existing),
    },
  });
}

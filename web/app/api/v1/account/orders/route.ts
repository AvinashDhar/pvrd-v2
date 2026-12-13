import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, requestAccount } from "@/lib/api/http";
import { db } from "@/lib/db";
import { salesOrders } from "@/lib/db/schema";

export async function GET(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return access.response;
  if (!access.account) return apiError("Sign in to view orders.", 401);

  const rows = await db
    .select({
      id: salesOrders.id,
      reference: salesOrders.reference,
      status: salesOrders.status,
      isEdited: salesOrders.isEdited,
      customerName: salesOrders.customerName,
      createdAt: salesOrders.createdAt,
      updatedAt: salesOrders.updatedAt,
    })
    .from(salesOrders)
    .where(eq(salesOrders.customerId, access.account.id))
    .orderBy(desc(salesOrders.createdAt))
    .limit(50);

  return NextResponse.json({
    data: rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      status: row.status,
      isEdited: row.isEdited,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
}

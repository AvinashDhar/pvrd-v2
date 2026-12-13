import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  newId,
  productVariants,
  products,
  salesOrderItems,
  salesOrders,
  salesOrderVersions,
  users,
  type SalesOrderSnapshot,
  type SalesOrderSnapshotLine,
} from "@/lib/db/schema";

export type { SalesOrderSnapshotLine };
import { creditPurchasePoints } from "@/lib/loyalty/service";
import { moneyAmount } from "@/lib/pricing";

function orderReference() {
  const stamp = Date.now().toString(36).toUpperCase();
  return `SO${stamp.slice(-8)}`;
}

export async function findCustomerByMobile(mobile: string) {
  const trimmed = mobile.trim();
  if (!trimmed) return null;
  const [exact] = await db.select().from(users).where(eq(users.mobile, trimmed)).limit(1);
  if (exact) return exact;
  // Also accept last-10-digit match for numbers stored with country code.
  const digits = trimmed.replace(/\D/g, "").slice(-10);
  if (digits.length < 10) return null;
  const [row] = await db
    .select()
    .from(users)
    .where(sql`RIGHT(REGEXP_REPLACE(${users.mobile}, '[^0-9]', ''), 10) = ${digits}`)
    .limit(1);
  return row ?? null;
}

/** Create a basic customer with name + mobile only (admin booking). Reuses existing mobile. */
export async function ensureBasicCustomer(input: {
  name: string;
  mobile: string;
  createdByAdminId?: string | null;
}) {
  const existing = await findCustomerByMobile(input.mobile);
  if (existing) return existing;

  const id = newId();
  await db.insert(users).values({
    id,
    name: input.name.trim(),
    mobile: input.mobile.trim(),
    passwordHash: "!", // placeholder; self-registration later keeps name
    userType: "consumer",
    status: "active",
    createdByAdminId: input.createdByAdminId ?? null,
  });
  return (await db.select().from(users).where(eq(users.id, id)).limit(1))[0]!;
}

export async function createSalesOrder(input: {
  customerId?: string | null;
  customerName: string;
  customerMobile: string;
  customerAddress?: string | null;
  createdByAdminId?: string | null;
  createdByName: string;
  remarks?: string | null;
  lines: SalesOrderSnapshotLine[];
}) {
  const id = newId();
  const reference = orderReference();
  const snapshot: SalesOrderSnapshot = {
    customerName: input.customerName,
    customerMobile: input.customerMobile,
    customerAddress: input.customerAddress ?? null,
    remarks: input.remarks ?? null,
    lines: input.lines,
  };

  await db.insert(salesOrders).values({
    id,
    reference,
    customerId: input.customerId ?? null,
    customerName: input.customerName,
    customerMobile: input.customerMobile,
    customerAddress: input.customerAddress ?? null,
    createdByAdminId: input.createdByAdminId ?? null,
    createdByName: input.createdByName,
    status: "saved",
    isEdited: false,
    remarks: input.remarks ?? null,
  });

  await db.insert(salesOrderVersions).values({
    id: newId(),
    orderId: id,
    versionNumber: 1,
    remarks: input.remarks ?? null,
    snapshot,
  });

  await insertVersionLines(id, 1, input.lines);
  if (input.customerId) {
    await maybeCreditOrderLoyalty({
      orderId: id,
      customerId: input.customerId,
      lines: input.lines,
      versionNumber: 1,
    });
  }
  return getSalesOrder(id);
}

async function maybeCreditOrderLoyalty(input: {
  orderId: string;
  customerId: string;
  lines: SalesOrderSnapshotLine[];
  versionNumber: number;
}) {
  const [customer] = await db.select().from(users).where(eq(users.id, input.customerId)).limit(1);
  if (!customer || customer.status !== "active") return;

  const productIds = input.lines.map((line) => line.productId).filter((id): id is string => Boolean(id));
  const variantIds = input.lines.map((line) => line.variantId).filter((id): id is string => Boolean(id));
  const [productRows, variantRows] = await Promise.all([
    productIds.length > 0
      ? db
          .select({
            id: products.id,
            price: products.price,
            points: products.points,
          })
          .from(products)
          .where(inArray(products.id, productIds))
      : Promise.resolve([]),
    variantIds.length > 0
      ? db
          .select({
            id: productVariants.id,
            price: productVariants.price,
            attributes: productVariants.attributes,
          })
          .from(productVariants)
          .where(inArray(productVariants.id, variantIds))
      : Promise.resolve([]),
  ]);
  const byId = new Map(productRows.map((row) => [row.id, row]));
  const variantById = new Map(variantRows.map((row) => [row.id, row]));

  const itemRows = await db
    .select()
    .from(salesOrderItems)
    .where(and(eq(salesOrderItems.orderId, input.orderId), eq(salesOrderItems.versionNumber, input.versionNumber)))
    .orderBy(salesOrderItems.sortOrder);

  const creditLines = itemRows.flatMap((item) => {
    if (!item.productId) return [];
    const product = byId.get(item.productId);
    if (!product) return [];
    const variant = item.variantId ? variantById.get(item.variantId) : undefined;
    const variantAttrs =
      variant?.attributes && typeof variant.attributes === "object"
        ? (variant.attributes as Record<string, unknown>)
        : {};
    const tradePrice =
      (variant?.price != null && variant.price !== "" ? moneyAmount(variant.price) : null) ??
      moneyAmount(product.price) ??
      0;
    const sellingRate = moneyAmount(item.quotedRate) ?? tradePrice;
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const variantPoints =
      variantAttrs.points != null && variantAttrs.points !== "" ? Number(variantAttrs.points) : null;
    const rawPoints = variantPoints != null && Number.isFinite(variantPoints) ? variantPoints : Number(product.points) || 0;
    const basePoints = Math.max(0, Math.floor(rawPoints));
    const points = basePoints * qty;
    if (points <= 0) return [];
    return [
      {
        orderItemId: item.id,
        productId: item.productId,
        sellingRate,
        tradePrice,
        points,
      },
    ];
  });

  if (creditLines.length === 0) return;
  try {
    await creditPurchasePoints({
      userId: customer.id,
      userType: customer.userType,
      orderId: input.orderId,
      lines: creditLines,
    });
  } catch {
    // Loyalty credit must not block order booking.
  }
}

/** Edit creates version 2 on first edit; subsequent edits overwrite version 2 only. */
export async function editSalesOrder(
  orderId: string,
  input: {
    customerName: string;
    customerMobile: string;
    customerAddress?: string | null;
    remarks?: string | null;
    lines: SalesOrderSnapshotLine[];
  },
) {
  const order = await getSalesOrder(orderId);
  if (!order) return { error: "Order not found." };

  const snapshot: SalesOrderSnapshot = {
    customerName: input.customerName,
    customerMobile: input.customerMobile,
    customerAddress: input.customerAddress ?? null,
    remarks: input.remarks ?? null,
    lines: input.lines,
  };

  const [v2] = await db
    .select()
    .from(salesOrderVersions)
    .where(and(eq(salesOrderVersions.orderId, orderId), eq(salesOrderVersions.versionNumber, 2)))
    .limit(1);

  if (!v2) {
    await db.insert(salesOrderVersions).values({
      id: newId(),
      orderId,
      versionNumber: 2,
      remarks: input.remarks ?? null,
      snapshot,
    });
  } else {
    await db
      .update(salesOrderVersions)
      .set({ remarks: input.remarks ?? null, snapshot, updatedAt: new Date() })
      .where(eq(salesOrderVersions.id, v2.id));
    await db
      .delete(salesOrderItems)
      .where(and(eq(salesOrderItems.orderId, orderId), eq(salesOrderItems.versionNumber, 2)));
  }

  await insertVersionLines(orderId, 2, input.lines);
  await db
    .update(salesOrders)
    .set({
      customerName: input.customerName,
      customerMobile: input.customerMobile,
      customerAddress: input.customerAddress ?? null,
      remarks: input.remarks ?? null,
      isEdited: true,
      updatedAt: new Date(),
    })
    .where(eq(salesOrders.id, orderId));

  return getSalesOrder(orderId);
}

async function insertVersionLines(orderId: string, versionNumber: number, lines: SalesOrderSnapshotLine[]) {
  if (lines.length === 0) return;
  await db.insert(salesOrderItems).values(
    lines.map((line, index) => ({
      id: newId(),
      orderId,
      versionNumber,
      productId: line.productId ?? null,
      variantId: line.variantId ?? null,
      isManual: line.isManual,
      particular: line.particular,
      quantity: line.quantity,
      unit: line.unit,
      quotedRate: line.quotedRate ?? null,
      sortOrder: index,
    })),
  );
}

export async function getSalesOrder(orderId: string) {
  const [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId)).limit(1);
  if (!order) return null;
  const versions = await db
    .select()
    .from(salesOrderVersions)
    .where(eq(salesOrderVersions.orderId, orderId))
    .orderBy(salesOrderVersions.versionNumber);
  const items = await db
    .select()
    .from(salesOrderItems)
    .where(eq(salesOrderItems.orderId, orderId))
    .orderBy(salesOrderItems.versionNumber, salesOrderItems.sortOrder);
  return { ...order, versions, items };
}

export async function listSalesOrders(options: { limit?: number; q?: string } = {}) {
  const limit = options.limit ?? 50;
  const q = options.q?.trim() ?? "";
  const term = q ? `%${q.replace(/[%_]/g, "")}%` : "";
  const match = term
    ? or(like(salesOrders.reference, term), like(salesOrders.customerName, term), like(salesOrders.customerMobile, term))
    : undefined;
  const query = db.select().from(salesOrders);
  return (match ? query.where(match) : query).orderBy(desc(salesOrders.createdAt)).limit(limit);
}

/** Removes the order, its versions, and its lines. Loyalty already credited is left on the account. */
export async function deleteSalesOrder(orderId: string) {
  const [order] = await db
    .select({ id: salesOrders.id, reference: salesOrders.reference, customerName: salesOrders.customerName })
    .from(salesOrders)
    .where(eq(salesOrders.id, orderId))
    .limit(1);
  if (!order) return null;
  await db.delete(salesOrders).where(eq(salesOrders.id, orderId));
  return order;
}

/** WhatsApp-ready plain text summary of the latest version. */
export function formatOrderWhatsAppSummary(order: NonNullable<Awaited<ReturnType<typeof getSalesOrder>>>) {
  const latest = order.versions.find((v) => v.versionNumber === (order.isEdited ? 2 : 1)) ?? order.versions[0];
  const snap = latest?.snapshot;
  const lines = (snap?.lines ?? []).map((line, i) => {
    const rate = line.quotedRate ? ` @ ₹${line.quotedRate}` : "";
    return `${i + 1}. ${line.particular} — ${line.quantity} ${line.unit}${rate}`;
  });
  const edited = order.isEdited ? " (EDITED)" : "";
  return [
    `OM PVRD Order ${order.reference}${edited}`,
    `Customer: ${order.customerName}`,
    `Mobile: ${order.customerMobile}`,
    order.customerAddress ? `Address: ${order.customerAddress}` : null,
    "",
    ...lines,
    order.remarks ? `\nRemarks: ${order.remarks}` : null,
  ]
    .filter((part) => part != null)
    .join("\n");
}

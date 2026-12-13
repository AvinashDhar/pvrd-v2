/**
 * Smoke: sales order create/edit versioning + favourites list.
 * Usage: npx tsx scripts/smoke-orders-favourites.ts
 */
import assert from "node:assert/strict";
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

async function main() {
  const { createSalesOrder, editSalesOrder, getSalesOrder, formatOrderWhatsAppSummary } = await import(
    "../lib/orders/sales-orders"
  );
  const { ensureBasicCustomer } = await import("../lib/orders/sales-orders");
  const { listUserFavourites, toggleFavourite } = await import("../lib/favourites/service");
  const { db } = await import("../lib/db");
  const { products } = await import("../lib/db/schema");

  const [product] = await db.select({ id: products.id, name: products.name }).from(products).limit(1);
  assert.ok(product, "need at least one product");

  const customer = await ensureBasicCustomer({
    name: "Smoke Customer",
    mobile: `9${String(Date.now()).slice(-9)}`,
  });

  const created = await createSalesOrder({
    customerId: customer.id,
    customerName: customer.name,
    customerMobile: customer.mobile,
    createdByName: "Smoke Admin",
    remarks: "smoke",
    lines: [
      {
        productId: product.id,
        isManual: false,
        particular: product.name,
        quantity: "2",
        unit: "Pcs",
        quotedRate: "100",
      },
      {
        isManual: true,
        particular: "Manual fitting",
        quantity: "1",
        unit: "Set",
        quotedRate: null,
      },
    ],
  });
  assert.ok(created);
  assert.equal(created!.versions.length, 1);
  assert.equal(created!.isEdited, false);

  const edited = await editSalesOrder(created!.id, {
    customerName: customer.name,
    customerMobile: customer.mobile,
    remarks: "edited",
    lines: [
      {
        productId: product.id,
        isManual: false,
        particular: product.name,
        quantity: "3",
        unit: "Pcs",
        quotedRate: "110",
      },
    ],
  });
  assert.ok(edited && !("error" in edited));
  const again = await getSalesOrder(created!.id);
  assert.equal(again!.isEdited, true);
  assert.equal(again!.versions.length, 2);
  assert.ok(formatOrderWhatsAppSummary(again!).includes(again!.reference));

  const fav = await toggleFavourite({ userId: customer.id, productId: product.id });
  assert.equal(fav.favourited, true);
  const list = await listUserFavourites(customer.id);
  assert.ok(list.some((row) => row.productId === product.id));
  await toggleFavourite({ userId: customer.id, productId: product.id });

  console.log("ok smoke-orders-favourites");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

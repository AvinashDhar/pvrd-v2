"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { activityLogs, products } from "@/lib/db/schema";
import { roundRupee } from "@/lib/pricing";

type Change = {
  id: string;
  mrp: string;
  price: string;
  contractorPrice: string;
  consumerPrice: string;
};

function money(value: string) {
  const text = value.trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) return null;
  return number;
}

export async function saveBulkPrices(changes: Change[]) {
  const session = await getAdminSession();
  if (!session) return { error: "Sign in again." };
  if (!Array.isArray(changes) || changes.length === 0) {
    return { error: "No price changes to save." };
  }
  if (changes.length > 200) return { error: "Save at most 200 products at a time." };

  let saved = 0;
  for (const change of changes) {
    const mrp = money(change.mrp);
    const price = money(change.price);
    if (mrp == null || price == null) {
      return { error: `Invalid MRP or Trade price for product ${change.id}.` };
    }
    const contractorRaw = money(change.contractorPrice);
    const consumerRaw = money(change.consumerPrice);
    await db
      .update(products)
      .set({
        mrp: mrp.toFixed(2),
        price: price.toFixed(2),
        contractorPrice: contractorRaw == null ? null : roundRupee(contractorRaw).toFixed(2),
        consumerPrice: consumerRaw == null ? null : roundRupee(consumerRaw).toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(products.id, change.id));
    saved += 1;
  }

  await db.insert(activityLogs).values({
    title: `${session.name} bulk-updated prices on ${saved} products`,
    entityType: "product",
  });
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/bulk-prices");
  revalidatePath("/products");
  revalidatePath("/");
  return { message: `Saved prices for ${saved} product${saved === 1 ? "" : "s"}.` };
}

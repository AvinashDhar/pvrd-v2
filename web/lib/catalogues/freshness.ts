import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { catalogues, productCategories, products } from "@/lib/db/schema";

export async function markCataloguesStale(categoryIds: Array<string | null | undefined>) {
  const ids = [...new Set(categoryIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;
  await db
    .update(catalogues)
    .set({ status: "stale" })
    .where(and(inArray(catalogues.categoryId, ids), eq(catalogues.status, "active")));
  revalidatePath("/admin/catalogues");
  revalidatePath("/catalogues");
}

/** Mark every catalogue that lists these products, including extra categories and categories they just left. */
export async function markProductCataloguesStale(
  productIds: string[],
  alsoCategoryIds: Array<string | null | undefined> = [],
) {
  const ids = [...new Set(productIds.filter(Boolean))];
  const categoryIds = [...alsoCategoryIds];
  if (ids.length > 0) {
    const [owned, linked] = await Promise.all([
      db.select({ categoryId: products.categoryId }).from(products).where(inArray(products.id, ids)),
      db
        .select({ categoryId: productCategories.categoryId })
        .from(productCategories)
        .where(inArray(productCategories.productId, ids)),
    ]);
    categoryIds.push(
      ...owned.map((row) => row.categoryId),
      ...linked.map((row) => row.categoryId),
    );
  }
  await markCataloguesStale(categoryIds);
}

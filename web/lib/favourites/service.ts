import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { variantDisplayName } from "@/lib/catalogue/display-name";
import { db } from "@/lib/db";
import { brands, categories, favourites, newId, productImages, productVariants, products } from "@/lib/db/schema";

export async function toggleFavourite(input: {
  userId: string;
  productId: string;
  variantId?: string | null;
}) {
  const variantKey = input.variantId ?? "";
  const existing = await db
    .select({ id: favourites.id })
    .from(favourites)
    .where(
      and(
        eq(favourites.userId, input.userId),
        eq(favourites.productId, input.productId),
        eq(favourites.variantKey, variantKey),
      ),
    )
    .limit(1);

  if (existing[0]) {
    await db.delete(favourites).where(eq(favourites.id, existing[0].id));
    await db
      .update(products)
      .set({ favouriteCount: sql`GREATEST(0, ${products.favouriteCount} - 1)` })
      .where(eq(products.id, input.productId));
    return { favourited: false };
  }

  await db.insert(favourites).values({
    id: newId(),
    userId: input.userId,
    productId: input.productId,
    variantId: input.variantId ?? null,
    variantKey,
  });
  await db
    .update(products)
    .set({ favouriteCount: sql`${products.favouriteCount} + 1` })
    .where(eq(products.id, input.productId));
  return { favourited: true };
}

export async function listUserFavourites(userId: string) {
  const rows = await db
    .select({
      id: favourites.id,
      productId: favourites.productId,
      variantId: favourites.variantId,
      createdAt: favourites.createdAt,
      name: products.name,
      sku: products.sku,
      mrp: products.mrp,
      price: products.price,
      consumerPrice: products.consumerPrice,
      contractorPrice: products.contractorPrice,
      outOfStock: products.outOfStock,
      categoryId: products.categoryId,
      categoryName: categories.name,
      categorySlug: categories.slug,
      favouriteCount: products.favouriteCount,
      brandName: brands.name,
      variantName: productVariants.name,
      variantFinish: productVariants.finish,
      variantSize: productVariants.size,
      variantPrice: productVariants.price,
      variantAttributes: productVariants.attributes,
    })
    .from(favourites)
    .innerJoin(products, eq(favourites.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(productVariants, eq(favourites.variantId, productVariants.id))
    .where(eq(favourites.userId, userId))
    .orderBy(desc(favourites.createdAt));

  if (rows.length === 0) return [];
  const images = await db
    .select()
    .from(productImages)
    .where(inArray(productImages.productId, rows.map((row) => row.productId)))
    .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));
  const imageByVariant = new Map<string, string>();
  const imageByProduct = new Map<string, string>();
  for (const image of images) {
    if (image.variantId && !imageByVariant.has(image.variantId)) {
      imageByVariant.set(image.variantId, image.url);
    }
    if (!image.variantId && !imageByProduct.has(image.productId)) {
      imageByProduct.set(image.productId, image.url);
    }
  }
  return rows.map((row) => {
    const attrs =
      row.variantAttributes && typeof row.variantAttributes === "object"
        ? (row.variantAttributes as Record<string, unknown>)
        : {};
    const attrText = (key: string) => {
      const value = attrs[key];
      if (value == null || value === "") return null;
      const text = String(value).trim();
      return text || null;
    };
    const modelNumber = attrText("modelNumber") ?? attrText("model");
    const variantSku = attrText("sku") ?? attrText("productCode");
    const mrpAttr = attrText("mrp");
    const contractorAttr = attrText("contractorPrice");
    const consumerAttr = attrText("consumerPrice");
    const displayName = row.variantId
      ? variantDisplayName(row.name, {
          name: row.variantName,
          modelNumber,
          finish: row.variantFinish,
          size: row.variantSize,
        })
      : row.name;
    const mrp = mrpAttr ?? row.mrp;
    const price = row.variantPrice != null && row.variantPrice !== "" ? row.variantPrice : row.price;
    const contractorPrice = contractorAttr ?? row.contractorPrice;
    const consumerPrice = consumerAttr ?? (mrpAttr ? mrpAttr : row.consumerPrice);

    return {
      id: row.id,
      productId: row.productId,
      variantId: row.variantId,
      createdAt: row.createdAt,
      name: displayName,
      sku: variantSku || row.sku,
      mrp,
      price,
      consumerPrice,
      contractorPrice,
      outOfStock: row.outOfStock,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categorySlug: row.categorySlug,
      favouriteCount: row.favouriteCount,
      brandName: row.brandName ?? "",
      image: (row.variantId ? imageByVariant.get(row.variantId) : null) ?? imageByProduct.get(row.productId) ?? null,
    };
  });
}

export async function listMostLiked(limit = 12) {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      mrp: products.mrp,
      price: products.price,
      consumerPrice: products.consumerPrice,
      contractorPrice: products.contractorPrice,
      outOfStock: products.outOfStock,
      favouriteCount: products.favouriteCount,
      categorySlug: categories.slug,
      categoryName: categories.name,
      brandName: brands.name,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(and(eq(products.status, "active"), sql`${products.favouriteCount} > 0`))
    .orderBy(desc(products.favouriteCount), asc(products.name))
    .limit(limit);

  if (rows.length === 0) return [];
  const images = await db
    .select()
    .from(productImages)
    .where(inArray(productImages.productId, rows.map((row) => row.id)))
    .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));

  const imageByProduct = new Map<string, string>();
  for (const image of images) {
    if (!imageByProduct.has(image.productId)) imageByProduct.set(image.productId, image.url);
  }

  return rows.map((row) => ({
    ...row,
    image: imageByProduct.get(row.id) ?? null,
  }));
}

export async function listFavouritedProductIds(userId: string) {
  const rows = await db
    .select({ productId: favourites.productId })
    .from(favourites)
    .where(eq(favourites.userId, userId));
  return new Set(rows.map((row) => row.productId));
}

export async function listFavouritedKeys(userId: string) {
  const rows = await db
    .select({ productId: favourites.productId, variantKey: favourites.variantKey })
    .from(favourites)
    .where(eq(favourites.userId, userId));
  return new Set(rows.map((row) => `${row.productId}:${row.variantKey}`));
}

export async function isFavourited(userId: string, productId: string, variantId?: string | null) {
  const variantKey = variantId ?? "";
  const [row] = await db
    .select({ id: favourites.id })
    .from(favourites)
    .where(
      and(eq(favourites.userId, userId), eq(favourites.productId, productId), eq(favourites.variantKey, variantKey)),
    )
    .limit(1);
  return Boolean(row);
}

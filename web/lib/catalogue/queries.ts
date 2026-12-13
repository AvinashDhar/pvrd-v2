import { cache } from "react";
import { type AnyColumn, and, asc, count, desc, eq, exists, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  brandCategories,
  brands,
  categories,
  analyticsEvents,
  productCategories,
  productImages,
  productVariants,
  products,
  subcategories,
} from "@/lib/db/schema";
import { fallbackImage } from "@/lib/media";
import { readFields, readVariantFields } from "@/lib/catalogue/fields";
import { parseCustomVariantFields } from "@/lib/catalogue/variant-fields";
import { ensureBuiltinSchemas } from "@/lib/categories/sync";
import { searchTokens } from "@/lib/catalogue/search";

/**
 * Substring match via LOCATE so characters like "_" in "DARK_BROWN" stay literal
 * (LIKE would treat "_" as a single-char wildcard, and stripping it broke finish search).
 */
function contains(column: AnyColumn, value: string) {
  return sql`locate(${value.toLowerCase()}, lower(${column})) > 0`;
}

/** Match finish/shade/size/model stored inside attributes JSON. */
function attributeMatches(column: AnyColumn, value: string) {
  const term = value.toLowerCase();
  return or(
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.shadeName')))) > 0`,
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.shadeNumber')))) > 0`,
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.finish')))) > 0`,
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.size')))) > 0`,
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.modelNumber')))) > 0`,
    sql`locate(${term}, lower(json_unquote(json_extract(${column}, '$.model')))) > 0`,
  );
}

function variantMatches(value: string) {
  const term = value.toLowerCase();
  return exists(
    db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.productId, products.id),
          or(
            contains(productVariants.name, value),
            contains(productVariants.finish, value),
            contains(productVariants.size, value),
            attributeMatches(productVariants.attributes, value),
            sql`locate(${term}, lower(json_unquote(json_extract(${productVariants.attributes}, '$.sku')))) > 0`,
            sql`locate(${term}, lower(json_unquote(json_extract(${productVariants.attributes}, '$.productCode')))) > 0`,
            sql`locate(${term}, lower(json_unquote(json_extract(${productVariants.attributes}, '$.description')))) > 0`,
          ),
        ),
      ),
  );
}

function singleTokenCondition(token: string) {
  return or(
    contains(products.name, token),
    contains(products.sku, token),
    contains(products.productCode, token),
    contains(products.description, token),
    contains(products.attributesText, token),
    contains(categories.name, token),
    contains(subcategories.name, token),
    contains(brands.name, token),
    attributeMatches(products.attributes, token),
    variantMatches(token),
  );
}

export async function listCategories() {
  await ensureBuiltinSchemas();
  const rows = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  const totals = await db
    .select({ categoryId: products.categoryId, total: count() })
    .from(products)
    .groupBy(products.categoryId);
  const counts = new Map(totals.map((row) => [row.categoryId, row.total]));
  const nested = await listSubcategories();

  return rows.map((row) => ({
    ...row,
    productCount: counts.get(row.id) ?? 0,
    fields: readFields(row.fieldSchema),
    variantFields: readVariantFields(row.variantSchema),
    subcategories: nested.filter((item) => item.categoryId === row.id),
  }));
}

export async function listSubcategories(categoryId?: string) {
  const rows = await db
    .select()
    .from(subcategories)
    .where(categoryId ? eq(subcategories.categoryId, categoryId) : undefined)
    .orderBy(asc(subcategories.sortOrder), asc(subcategories.name));
  if (rows.length === 0) return [];

  const totals = await db
    .select({ subcategoryId: products.subcategoryId, total: count() })
    .from(products)
    .where(
      and(
        inArray(
          products.subcategoryId,
          rows.map((row) => row.id),
        ),
      ),
    )
    .groupBy(products.subcategoryId);
  const counts = new Map(totals.map((row) => [row.subcategoryId, row.total]));

  return rows.map((row) => ({
    ...row,
    productCount: counts.get(row.id) ?? 0,
    fields: readFields(row.fieldSchema),
    variantFields: readVariantFields(row.variantSchema),
  }));
}

export async function getSubcategory(id: string) {
  const [row] = await db.select().from(subcategories).where(eq(subcategories.id, id)).limit(1);
  if (!row) return null;
  const [total] = await db
    .select({ total: count() })
    .from(products)
    .where(eq(products.subcategoryId, id));
  return {
    ...row,
    productCount: total?.total ?? 0,
    fields: readFields(row.fieldSchema),
    variantFields: readVariantFields(row.variantSchema),
  };
}

export async function getCategory(id: string) {
  await ensureBuiltinSchemas();
  const [row] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!row) return null;
  const [[total], nested] = await Promise.all([
    db.select({ total: count() }).from(products).where(eq(products.categoryId, id)),
    listSubcategories(id),
  ]);
  return {
    ...row,
    productCount: total?.total ?? 0,
    fields: readFields(row.fieldSchema),
    variantFields: readVariantFields(row.variantSchema),
    subcategories: nested,
  };
}

export async function listBrands(filters?: { q?: string; status?: string; categoryId?: string }) {
  const conditions = [];
  const q = filters?.q?.trim();
  if (q) conditions.push(contains(brands.name, q));
  if (filters?.status && filters.status !== "all") conditions.push(eq(brands.status, filters.status as "active"));
  if (filters?.categoryId) {
    const links = await db
      .select({ brandId: brandCategories.brandId })
      .from(brandCategories)
      .where(eq(brandCategories.categoryId, filters.categoryId));
    const ids = links.map((link) => link.brandId);
    if (ids.length === 0) return [];
    conditions.push(inArray(brands.id, ids));
  }

  const rows = await db
    .select()
    .from(brands)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(brands.name);

  return attachBrandMeta(rows);
}

async function attachBrandMeta<T extends { id: string }>(rows: T[]) {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const links = await db
    .select({
      brandId: brandCategories.brandId,
      categoryId: categories.id,
      categoryName: categories.name,
    })
    .from(brandCategories)
    .innerJoin(categories, eq(brandCategories.categoryId, categories.id))
    .where(inArray(brandCategories.brandId, ids));
  const totals = await db
    .select({ brandId: products.brandId, total: count() })
    .from(products)
    .where(inArray(products.brandId, ids))
    .groupBy(products.brandId);
  const names = new Map<string, string[]>();
  for (const link of links) {
    const current = names.get(link.brandId) ?? [];
    current.push(link.categoryName);
    names.set(link.brandId, current);
  }
  const counts = new Map(totals.map((row) => [row.brandId, row.total]));
  return rows.map((row) => ({
    ...row,
    categoryNames: names.get(row.id) ?? [],
    categoryIds: links.filter((link) => link.brandId === row.id).map((link) => link.categoryId),
    productCount: counts.get(row.id) ?? 0,
  }));
}

export async function getBrand(id: string) {
  const [row] = await db.select().from(brands).where(eq(brands.id, id)).limit(1);
  if (!row) return null;
  const [enriched] = await attachBrandMeta([row]);
  return enriched;
}

export type ProductFilters = {
  q?: string;
  categoryId?: string;
  subcategoryId?: string;
  brandId?: string;
  status?: string;
  stock?: string;
  categoryStatus?: "active" | "inactive" | "hidden";
  subcategoryStatus?: "active" | "inactive" | "hidden";
  excludeId?: string;
  minPrice?: string;
  maxPrice?: string;
  sort?: string;
  dir?: string;
  limit?: number;
  offset?: number;
};

const productSortColumns = {
  name: products.name,
  sku: products.sku,
  category: categories.name,
  subcategory: subcategories.name,
  brand: brands.name,
  mrp: products.mrp,
  price: products.price,
  status: products.status,
  created: products.createdAt,
} as const;

function productConditions(filters: ProductFilters) {
  const conditions = [];
  const tokens = searchTokens(filters.q);
  if (tokens.length > 0) {
    for (const token of tokens) {
      conditions.push(singleTokenCondition(token));
    }
  }
  if (filters.categoryId) {
    // Include products assigned via product_categories (multi-category) as well as primary category_id.
    conditions.push(
      or(
        eq(products.categoryId, filters.categoryId),
        exists(
          db
            .select({ productId: productCategories.productId })
            .from(productCategories)
            .where(
              and(
                eq(productCategories.productId, products.id),
                eq(productCategories.categoryId, filters.categoryId),
              ),
            ),
        ),
      ),
    );
  }
  if (filters.subcategoryId) conditions.push(eq(products.subcategoryId, filters.subcategoryId));
  if (filters.brandId) conditions.push(eq(products.brandId, filters.brandId));
  if (filters.excludeId) conditions.push(ne(products.id, filters.excludeId));
  if (filters.status && filters.status !== "all") conditions.push(eq(products.status, filters.status as "active"));
  if (filters.stock === "out-of-stock") conditions.push(eq(products.outOfStock, true));
  if (filters.stock === "in-stock") conditions.push(eq(products.outOfStock, false));
  if (filters.categoryStatus) conditions.push(eq(categories.status, filters.categoryStatus));
  if (filters.subcategoryStatus) {
    conditions.push(
      or(isNull(products.subcategoryId), eq(subcategories.status, filters.subcategoryStatus)),
    );
  }
  if (filters.minPrice) conditions.push(gte(products.price, filters.minPrice));
  if (filters.maxPrice) conditions.push(lte(products.price, filters.maxPrice));
  return conditions;
}

function productListQuery(filters: ProductFilters) {
  const conditions = productConditions(filters);
  return db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      productCode: products.productCode,
      mrp: products.mrp,
      price: products.price,
      contractorPrice: products.contractorPrice,
      consumerPrice: products.consumerPrice,
      favouriteCount: products.favouriteCount,
      status: products.status,
      outOfStock: products.outOfStock,
      createdAt: products.createdAt,
      description: products.description,
      attributesText: products.attributesText,
      attributes: products.attributes,
      categoryId: products.categoryId,
      subcategoryId: products.subcategoryId,
      categoryName: categories.name,
      categorySlug: categories.slug,
      subcategoryName: subcategories.name,
      subcategorySlug: subcategories.slug,
      brandId: products.brandId,
      brandName: brands.name,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(subcategories, eq(products.subcategoryId, subcategories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(...orderProducts(filters.sort, filters.dir));
}

export async function countProducts(filters: ProductFilters = {}) {
  const conditions = productConditions(filters);
  const [row] = await db
    .select({ total: count() })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(subcategories, eq(products.subcategoryId, subcategories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(conditions.length ? and(...conditions) : undefined);
  return Number(row?.total ?? 0);
}

export async function listProducts(filters: ProductFilters = {}) {
  const limited =
    filters.limit == null
      ? productListQuery(filters)
      : productListQuery(filters).limit(filters.limit).offset(Math.max(0, filters.offset ?? 0));
  const rows = await limited;
  const images = await primaryImageMap(rows.map((row) => row.id));
  return rows.map((row) => ({ ...row, image: images.get(row.id) ?? fallbackImage }));
}

/** Active products that belong in each category catalogue, matching `listProducts` for that category. */
export async function activeCatalogueCounts() {
  const [categoryRows, productRows, linkRows] = await Promise.all([
    db.select({ id: categories.id, status: categories.status }).from(categories),
    db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        status: products.status,
        categoryStatus: categories.status,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id)),
    db
      .select({
        productId: productCategories.productId,
        categoryId: productCategories.categoryId,
      })
      .from(productCategories),
  ]);
  const categoryStatus = new Map(categoryRows.map((row) => [row.id, row.status]));
  const links = new Map<string, string[]>();
  for (const link of linkRows) {
    const list = links.get(link.productId) ?? [];
    list.push(link.categoryId);
    links.set(link.productId, list);
  }
  const sets = new Map<string, Set<string>>();
  for (const product of productRows) {
    if (product.status !== "active") continue;
    const assigned = new Set([product.categoryId, ...(links.get(product.id) ?? [])]);
    for (const categoryId of assigned) {
      const status = categoryStatus.get(categoryId);
      if (!status) continue;
      if (status === "active" && product.categoryStatus !== "active") continue;
      const set = sets.get(categoryId) ?? new Set<string>();
      set.add(product.id);
      sets.set(categoryId, set);
    }
  }
  return sets;
}

export async function productStats() {
  const [totals] = await db
    .select({
      total: count(),
      active: sql<number>`coalesce(sum(case when ${products.status} = 'active' then 1 else 0 end), 0)`,
      hidden: sql<number>`coalesce(sum(case when ${products.status} = 'hidden' then 1 else 0 end), 0)`,
      thisMonth: sql<number>`coalesce(sum(case when ${products.createdAt} >= date_format(utc_timestamp(), '%Y-%m-01') then 1 else 0 end), 0)`,
    })
    .from(products);
  return {
    total: Number(totals?.total ?? 0),
    active: Number(totals?.active ?? 0),
    hidden: Number(totals?.hidden ?? 0),
    thisMonth: Number(totals?.thisMonth ?? 0),
  };
}

export async function getProduct(id: string) {
  const [row] = await db
    .select({
      id: products.id,
      categoryId: products.categoryId,
      subcategoryId: products.subcategoryId,
      brandId: products.brandId,
      name: products.name,
      sku: products.sku,
      productCode: products.productCode,
      mrp: products.mrp,
      price: products.price,
      contractorPrice: products.contractorPrice,
      consumerPrice: products.consumerPrice,
      contractorDiscount: products.contractorDiscount,
      consumerDiscount: products.consumerDiscount,
      points: products.points,
      favouriteCount: products.favouriteCount,
      description: products.description,
      attributesText: products.attributesText,
      attributesList: products.attributesList,
      attributes: products.attributes,
      status: products.status,
      outOfStock: products.outOfStock,
      launchedAt: products.launchedAt,
      createdAt: products.createdAt,
      categoryName: categories.name,
      categorySlug: categories.slug,
      categoryStatus: categories.status,
      subcategoryName: subcategories.name,
      subcategorySlug: subcategories.slug,
      subcategoryStatus: subcategories.status,
      brandName: brands.name,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(subcategories, eq(products.subcategoryId, subcategories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(eq(products.id, id))
    .limit(1);
  if (!row) return null;

  const [allImages, variantRows, categoryLinks] = await Promise.all([
    db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(productImages.sortOrder),
    db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(productVariants.sortOrder),
    db.select().from(productCategories).where(eq(productCategories.productId, id)),
  ]);
  const images = allImages.filter((image) => !image.variantId);
  const variants = variantRows.map((variant) => {
    const variantImages = allImages.filter((image) => image.variantId === variant.id);
    const primary = variantImages.find((image) => image.isPrimary) ?? variantImages[0];
    return {
      ...variant,
      images: variantImages,
      imageUrl: primary?.url ?? null,
    };
  });

  const customVariantFields = parseCustomVariantFields(
    (row.attributes as Record<string, unknown> | null)?._customVariantFields,
  );

  return {
    ...row,
    attributes: Object.fromEntries(
      Object.entries((row.attributes ?? {}) as Record<string, string>).filter(([key]) => !key.startsWith("_")),
    ),
    customVariantFields,
    extraCategoryIds: categoryLinks.filter((link) => !link.isPrimary).map((link) => link.categoryId),
    categoryLinks,
    images,
    variants,
    image: images.find((image) => image.isPrimary)?.url ?? images[0]?.url ?? fallbackImage,
  };
}

function orderProducts(sort?: string, dir?: string) {
  const column = productSortColumns[sort as keyof typeof productSortColumns] ?? products.createdAt;
  const primary = dir === "asc" ? asc(column) : desc(column);
  return [primary, asc(products.id)];
}

export async function productAnalytics() {
  const [productRows, categoryRows, events] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        status: products.status,
        categoryId: products.categoryId,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id)),
    db.select({ id: categories.id, name: categories.name }).from(categories),
    db
      .select({
        entityId: analyticsEvents.entityId,
        type: analyticsEvents.type,
        total: count(),
      })
      .from(analyticsEvents)
      .where(eq(analyticsEvents.entityType, "product"))
      .groupBy(analyticsEvents.entityId, analyticsEvents.type),
  ]);

  const views = new Map<string, number>();
  const downloads = new Map<string, number>();
  for (const event of events) {
    const bucket = event.type === "download" ? downloads : event.type === "view" ? views : null;
    if (bucket) bucket.set(event.entityId, Number(event.total));
  }

  const ranked = (source: Map<string, number>) =>
    productRows
      .map((product) => ({ ...product, total: source.get(product.id) ?? 0 }))
      .filter((product) => product.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

  const categoryViews = new Map<string, number>();
  for (const product of productRows) {
    categoryViews.set(product.categoryId, (categoryViews.get(product.categoryId) ?? 0) + (views.get(product.id) ?? 0));
  }
  const topCategories = categoryRows
    .map((category) => ({ name: category.name, total: categoryViews.get(category.id) ?? 0 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const lowVisibility = productRows
    .map((product) => ({ ...product, total: views.get(product.id) ?? 0 }))
    .sort((a, b) => {
      const rank = (status: string) => (status === "hidden" ? 0 : status === "inactive" ? 1 : 2);
      return rank(a.status) - rank(b.status) || a.total - b.total;
    })
    .slice(0, 5);

  return {
    viewed: ranked(views),
    downloaded: ranked(downloads),
    topCategories,
    lowVisibility,
  };
}

async function primaryImageMap(ids: string[]) {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const rows = await db
    .select()
    .from(productImages)
    .where(and(inArray(productImages.productId, ids), isNull(productImages.variantId)))
    .orderBy(desc(productImages.isPrimary), productImages.sortOrder);
  for (const row of rows) {
    if (row.productId && !map.has(row.productId)) map.set(row.productId, row.url);
  }
  return map;
}

export const publicCatalogue = cache(async function publicCatalogue() {
  const [categoryRows, brandRows] = await Promise.all([
    listCategories(),
    listBrands({ status: "active" }),
  ]);
  const visibleCategories = categoryRows.filter((category) => category.status === "active");
  return { categories: visibleCategories, brands: brandRows };
});

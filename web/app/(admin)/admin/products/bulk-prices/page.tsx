import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { brands, categories, products } from "@/lib/db/schema";
import { BulkPriceEditor } from "@/components/admin/bulk-price-editor";

export default async function BulkPricesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; brand?: string }>;
}) {
  const params = await searchParams;
  const [categoryRows, brandRows] = await Promise.all([
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select({ id: brands.id, name: brands.name }).from(brands).orderBy(asc(brands.name)),
  ]);

  const conditions = [eq(products.status, "active")];
  if (params.category) conditions.push(eq(products.categoryId, params.category));
  if (params.brand) conditions.push(eq(products.brandId, params.brand));

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      productCode: products.productCode,
      mrp: products.mrp,
      price: products.price,
      contractorPrice: products.contractorPrice,
      consumerPrice: products.consumerPrice,
      brandName: brands.name,
      categoryName: categories.name,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .where(and(...conditions))
    .orderBy(asc(products.name))
    .limit(200);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold">Bulk price editing</h2>
          <p className="text-sm text-muted-foreground">
            Filter by category or brand, edit MRP / Trade / Contractor / Consumer independently, then Save All Changes.
          </p>
        </div>
        <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
          Back to products
        </Link>
      </div>

      <form className="flex flex-wrap gap-3">
        <select name="category" defaultValue={params.category ?? ""} className="pvrd-select">
          <option value="">All categories</option>
          {categoryRows.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select name="brand" defaultValue={params.brand ?? ""} className="pvrd-select">
          <option value="">All brands</option>
          {brandRows.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
          Apply filters
        </button>
      </form>

      <BulkPriceEditor
        products={rows.map((row) => ({
          id: row.id,
          name: row.name,
          sku: row.sku,
          productCode: row.productCode,
          mrp: row.mrp,
          price: row.price,
          contractorPrice: row.contractorPrice,
          consumerPrice: row.consumerPrice,
          brandName: row.brandName,
          categoryName: row.categoryName,
        }))}
      />
    </div>
  );
}

import { and, desc, eq, like, or, type SQL } from "drizzle-orm";
import { ImageIcon } from "lucide-react";
import { GalleryBrowser } from "@/components/admin/gallery-browser";
import { StatCard } from "@/components/admin/stat-card";
import { db } from "@/lib/db";
import { brands, categories, galleryAssets } from "@/lib/db/schema";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string; view?: string; categoryId?: string; brandId?: string }>;
}) {
  const filters = await searchParams;
  const q = filters.q?.trim() ?? "";
  const kind = filters.kind === "product" || filters.kind === "category" || filters.kind === "brand" ? filters.kind : "";
  const view = filters.view === "list" ? "list" : "grid";
  const categoryId = filters.categoryId?.trim() || "";
  const brandId = filters.brandId?.trim() || "";

  const where: SQL[] = [];
  if (q) {
    const term = `%${q.replace(/[%_]/g, "")}%`;
    where.push(or(like(galleryAssets.name, term), like(galleryAssets.sku, term), like(galleryAssets.productCode, term))!);
  }
  if (kind) where.push(eq(galleryAssets.kind, kind));
  if (categoryId) where.push(eq(galleryAssets.categoryId, categoryId));
  if (brandId) where.push(eq(galleryAssets.brandId, brandId));

  const [assets, categoryRows, brandRows] = await Promise.all([
    db
      .select()
      .from(galleryAssets)
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(galleryAssets.createdAt))
      .limit(240),
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.name),
    db.select({ id: brands.id, name: brands.name }).from(brands).orderBy(brands.name),
  ]);

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Gallery assets" value={assets.length} icon={ImageIcon} tone="blue" />
      </section>
      <GalleryBrowser
        assets={assets.map((asset) => ({
          id: asset.id,
          name: asset.name,
          url: asset.url,
          kind: asset.kind,
          sku: asset.sku,
          productCode: asset.productCode,
        }))}
        categories={categoryRows}
        brands={brandRows}
        filters={{ q, kind, view, categoryId, brandId }}
      />
    </div>
  );
}

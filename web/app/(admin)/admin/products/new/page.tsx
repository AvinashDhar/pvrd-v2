import { desc } from "drizzle-orm";
import { ProductForm } from "@/components/admin/product-form";
import { listBrands, listCategories } from "@/lib/catalogue/queries";
import { db } from "@/lib/db";
import { galleryAssets } from "@/lib/db/schema";

export default async function NewProductPage() {
  const [categories, brands, gallery] = await Promise.all([
    listCategories(),
    listBrands({ status: "active" }),
    db
      .select({ id: galleryAssets.id, name: galleryAssets.name, url: galleryAssets.url })
      .from(galleryAssets)
      .orderBy(desc(galleryAssets.createdAt))
      .limit(120),
  ]);

  return (
    <ProductForm
      categories={categories
        .filter((category) => category.status === "active")
        .map((category) => ({
          id: category.id,
          name: category.name,
          status: category.status,
          fields: category.fields,
          variantFields: category.variantFields,
          subcategories: category.subcategories.map((item) => ({
            id: item.id,
            name: item.name,
            status: item.status,
            fields: item.fields,
            variantFields: item.variantFields,
          })),
        }))}
      brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
      galleryAssets={gallery}
    />
  );
}

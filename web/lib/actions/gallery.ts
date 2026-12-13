"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { galleryAssets, galleryKinds, newId, type GalleryKind } from "@/lib/db/schema";
import { formError, type ActionNotice } from "@/lib/forms";
import { storeImage } from "@/lib/storage/images";

export async function uploadGalleryAssets(
  _prev: ActionNotice | null,
  formData: FormData,
): Promise<ActionNotice | null> {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");

  const kind = String(formData.get("kind") ?? "") as GalleryKind;
  if (!galleryKinds.includes(kind)) return formError("Choose product, category, or brand.", "kind");

  const categoryId = String(formData.get("categoryId") ?? "").trim() || null;
  const subcategoryId = String(formData.get("subcategoryId") ?? "").trim() || null;
  const brandId = String(formData.get("brandId") ?? "").trim() || null;
  const sku = String(formData.get("sku") ?? "").trim() || null;
  const productCode = String(formData.get("productCode") ?? "").trim() || null;
  const namePrefix = String(formData.get("name") ?? "").trim();

  if (kind === "brand" && !brandId) return formError("Select a brand for brand images.", "brandId");
  if ((kind === "product" || kind === "category") && !categoryId) {
    return formError("Assign a category (required for product/category uploads).", "categoryId");
  }

  const files = formData.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
  if (files.length === 0) return formError("Choose one or more images.", "files");

  let uploaded = 0;
  for (const file of files) {
    const id = newId();
    try {
      const stored = await storeImage(file, { folder: "products", id });
      await db.insert(galleryAssets).values({
        id,
        kind,
        name: namePrefix || file.name.replace(/\.[^.]+$/, "") || "Gallery image",
        url: stored.url,
        objectKey: stored.key,
        categoryId: kind === "brand" ? null : categoryId,
        subcategoryId: kind === "brand" ? null : subcategoryId,
        brandId: kind === "brand" ? brandId : brandId,
        sku,
        productCode,
        uploadedByAdminId: session.id,
      });
      uploaded += 1;
    } catch (error) {
      return formError(error instanceof Error ? error.message : "Upload failed.", "files");
    }
  }

  revalidatePath("/admin/gallery");
  return { message: `Uploaded ${uploaded} image${uploaded === 1 ? "" : "s"}.` };
}

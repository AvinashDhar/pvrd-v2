import { desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { buildCataloguePdf } from "@/lib/catalogues/content";
import { renderCataloguePdf } from "@/lib/catalogues/render";
import { db } from "@/lib/db";
import { catalogues } from "@/lib/db/schema";
import { removeStoredPdf, storePdf } from "@/lib/storage/objects";

export async function publishCataloguePdf(categoryId: string) {
  const built = await buildCataloguePdf(categoryId);
  if ("error" in built) return built;

  const pdf = await renderCataloguePdf(built.model);
  const bytes = Buffer.from(pdf);
  const stored = await storePdf(categoryId, bytes);
  const existing = await db
    .select()
    .from(catalogues)
    .where(eq(catalogues.categoryId, categoryId))
    .orderBy(desc(catalogues.generatedAt));
  const [current, ...extra] = existing;

  if (current) {
    await db
      .update(catalogues)
      .set({
        pdfUrl: stored.url,
        pdfKey: stored.key,
        status: "active",
        generatedAt: built.model.generatedAt,
      })
      .where(eq(catalogues.id, current.id));
    if (extra.length > 0) {
      await db.delete(catalogues).where(
        inArray(
          catalogues.id,
          extra.map((row) => row.id),
        ),
      );
      for (const row of extra) {
        if (row.pdfKey && row.pdfKey !== stored.key) await removeStoredPdf(row.pdfKey);
      }
    }
  } else {
    await db.insert(catalogues).values({
      categoryId,
      pdfUrl: stored.url,
      pdfKey: stored.key,
      status: "active",
      generatedAt: built.model.generatedAt,
    });
  }

  revalidatePath("/admin/catalogues");
  revalidatePath("/catalogues");
  revalidatePath("/");
  revalidatePath("/admin/reports");
  return {
    ok: true as const,
    bytes,
    pdfUrl: stored.url,
    pdfKey: stored.key,
    generatedAt: built.model.generatedAt,
    categoryName: built.model.categoryName,
  };
}

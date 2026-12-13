"use server";

import { revalidatePath } from "next/cache";
import { publishCataloguePdf } from "@/lib/catalogues/publish";
import { getAdminSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { activityLogs } from "@/lib/db/schema";

export type CatalogueActionState = { error: string } | { ok: true } | null;

export async function generateCatalogue(
  _previous: CatalogueActionState,
  formData: FormData,
): Promise<CatalogueActionState> {
  const session = await getAdminSession();
  if (!session) return { error: "Sign in again." };

  const categoryId = String(formData.get("categoryId") ?? "");
  try {
    const published = await publishCataloguePdf(categoryId);
    if ("error" in published) return { error: published.error };

    await db.insert(activityLogs).values({
      title: `${session.name} generated the ${published.categoryName} catalogue`,
      entityType: "catalogue",
      entityId: categoryId,
    });
    revalidatePath("/admin/catalogues");
    revalidatePath("/catalogues");
    revalidatePath("/");
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The catalogue could not be generated." };
  }
}

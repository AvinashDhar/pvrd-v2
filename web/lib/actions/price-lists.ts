"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { newId, priceLists } from "@/lib/db/schema";
import { formError, type ActionNotice } from "@/lib/forms";

export async function uploadPriceList(
  _prev: ActionNotice | null,
  formData: FormData,
): Promise<ActionNotice | null> {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");

  const title = String(formData.get("title") ?? "").trim();
  const file = formData.get("file");
  if (title.length < 2) return formError("Enter a title.", "title");
  if (!(file instanceof File) || file.size === 0) return formError("Choose a file to upload.", "file");
  if (file.size > 20 * 1024 * 1024) return formError("File must be 20MB or smaller.", "file");

  const id = newId();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "price-list.pdf";
  const key = `price-lists/${id}-${safeName}`;
  const dir = path.join(process.cwd(), "public", "uploads", "price-lists");
  await mkdir(dir, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(process.cwd(), "public", "uploads", "price-lists", `${id}-${safeName}`), buffer);
  const url = `/uploads/price-lists/${id}-${safeName}`;

  await db.insert(priceLists).values({
    id,
    title,
    fileUrl: url,
    fileKey: key,
    uploadedByAdminId: session.id,
  });

  revalidatePath("/admin/price-lists");
  return { message: "Price list uploaded." };
}

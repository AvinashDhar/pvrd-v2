import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { absoluteUrl, apiError } from "@/lib/api/http";
import { requireAdminMobile } from "@/lib/auth/admin-mobile";
import { db } from "@/lib/db";
import { priceLists } from "@/lib/db/schema";

export async function GET(request: Request) {
  const access = await requireAdminMobile(request);
  if (access.error || !access.admin) return apiError(access.error || "Admin session required.", 401);

  const rows = await db.select().from(priceLists).orderBy(desc(priceLists.createdAt)).limit(20);
  return NextResponse.json({
    data: rows.map((row) => ({
      id: row.id,
      title: row.title,
      fileUrl: absoluteUrl(request, row.fileUrl),
      createdAt: row.createdAt.toISOString(),
    })),
    latest: rows[0]
      ? {
          id: rows[0].id,
          title: rows[0].title,
          fileUrl: absoluteUrl(request, rows[0].fileUrl),
          createdAt: rows[0].createdAt.toISOString(),
        }
      : null,
  });
}

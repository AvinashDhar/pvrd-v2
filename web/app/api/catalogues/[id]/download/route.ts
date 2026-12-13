import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { recordProductEvent } from "@/lib/analytics";
import { publishCataloguePdf } from "@/lib/catalogues/publish";
import { db } from "@/lib/db";
import { catalogues, categories, products } from "@/lib/db/schema";
import { readStoredPdf } from "@/lib/storage/objects";

const categoryIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PDFs generated before this build used a different product set and price source. */
const CATALOGUE_FORMAT_AT = Date.parse("2026-12-13T06:45:00.000Z");

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const back = NextResponse.redirect(new URL("/catalogues", request.url));
  if (!categoryIdPattern.test(id)) return back;

  const rows = await db
    .select({
      pdfUrl: catalogues.pdfUrl,
      pdfKey: catalogues.pdfKey,
      status: catalogues.status,
      generatedAt: catalogues.generatedAt,
      name: categories.name,
    })
    .from(catalogues)
    .innerJoin(categories, eq(catalogues.categoryId, categories.id))
    .where(eq(catalogues.categoryId, id));
  const catalogue = rows
    .filter((row) => row.pdfUrl)
    .sort((a, b) => (b.generatedAt?.getTime() ?? 0) - (a.generatedAt?.getTime() ?? 0))[0];
  if (!catalogue?.pdfUrl) return back;

  const view = new URL(request.url).searchParams.get("view") === "1";
  if (!view) {
    const productRows = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.categoryId, id), eq(products.status, "active")));
    await recordProductEvent("download", productRows.map((row) => row.id));
  }

  let bytes: Buffer | null = null;
  if (catalogueNeedsRebuild(catalogue.status, catalogue.generatedAt)) {
    try {
      const published = await publishCataloguePdf(id);
      if (!("error" in published)) bytes = published.bytes;
    } catch {
      bytes = null;
    }
  }
  if (!bytes) bytes = await readStoredPdf(catalogue.pdfKey);
  if (!bytes) {
    if (catalogue.pdfUrl.startsWith("http")) {
      const target = new URL(catalogue.pdfUrl);
      if (catalogue.generatedAt) target.searchParams.set("v", String(catalogue.generatedAt.getTime()));
      return NextResponse.redirect(target);
    }
    return back;
  }

  const filename = pdfName(catalogue.name);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${view ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

function catalogueNeedsRebuild(status: string, generatedAt: Date | null) {
  if (status === "stale") return true;
  if (!generatedAt || generatedAt.getTime() < CATALOGUE_FORMAT_AT) return true;
  return false;
}

function pdfName(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "catalogue";
  return `${slug}-catalogue.pdf`;
}

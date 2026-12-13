import { and, avg, count, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, readPayload, requestAccount } from "@/lib/api/http";
import { db } from "@/lib/db";
import { newId, productReviews, products, users } from "@/lib/db/schema";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
  if (!product) return apiError("Product not found.", 404);

  const rows = await db
    .select({
      id: productReviews.id,
      rating: productReviews.rating,
      comment: productReviews.comment,
      createdAt: productReviews.createdAt,
      userName: users.name,
    })
    .from(productReviews)
    .innerJoin(users, eq(users.id, productReviews.userId))
    .where(eq(productReviews.productId, id))
    .orderBy(desc(productReviews.createdAt))
    .limit(50);

  const [summary] = await db
    .select({
      average: avg(productReviews.rating),
      total: count(),
    })
    .from(productReviews)
    .where(eq(productReviews.productId, id));

  return NextResponse.json({
    data: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      comment: row.comment,
      userName: row.userName,
      createdAt: row.createdAt.toISOString(),
    })),
    summary: {
      average: summary?.average ? Number(Number(summary.average).toFixed(1)) : 0,
      total: Number(summary?.total ?? 0),
    },
  });
}

export async function POST(request: Request, { params }: Params) {
  const access = await requestAccount(request);
  if (access.response) return access.response;
  if (!access.account) return apiError("Sign in to leave a review.", 401);

  const { id } = await params;
  const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
  if (!product) return apiError("Product not found.", 404);

  const payload = await readPayload(request);
  if (payload.error) return apiError(payload.error, 400, payload.field);
  const rating = Number(payload.fields.rating ?? 0);
  const comment = (payload.fields.comment ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return apiError("Choose a rating from 1 to 5.", 400, "rating");
  }

  const existing = await db
    .select({ id: productReviews.id })
    .from(productReviews)
    .where(and(eq(productReviews.productId, id), eq(productReviews.userId, access.account.id)))
    .limit(1);

  if (existing[0]) {
    await db
      .update(productReviews)
      .set({ rating, comment: comment || null })
      .where(eq(productReviews.id, existing[0].id));
  } else {
    await db.insert(productReviews).values({
      id: newId(),
      productId: id,
      userId: access.account.id,
      rating,
      comment: comment || null,
    });
  }

  return NextResponse.json({ data: { ok: true } });
}

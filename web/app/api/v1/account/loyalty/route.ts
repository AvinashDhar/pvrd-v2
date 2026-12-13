import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, requestAccount } from "@/lib/api/http";
import { db } from "@/lib/db";
import { loyaltyTransactions, loyaltyWallets } from "@/lib/db/schema";
import { maxRedeemable } from "@/lib/loyalty/rules";

export async function GET(request: Request) {
  const access = await requestAccount(request);
  if (access.response) return access.response;
  if (!access.account) return apiError("Sign in to view loyalty points.", 401);

  const [wallet] = await db.select().from(loyaltyWallets).where(eq(loyaltyWallets.userId, access.account.id)).limit(1);
  const available = wallet?.available ?? 0;
  const transactions = await db
    .select({
      id: loyaltyTransactions.id,
      type: loyaltyTransactions.type,
      points: loyaltyTransactions.points,
      note: loyaltyTransactions.note,
      createdAt: loyaltyTransactions.createdAt,
      expiresAt: loyaltyTransactions.expiresAt,
    })
    .from(loyaltyTransactions)
    .where(eq(loyaltyTransactions.userId, access.account.id))
    .orderBy(desc(loyaltyTransactions.createdAt))
    .limit(50);

  return NextResponse.json({
    data: {
      available,
      redeemed: wallet?.redeemed ?? 0,
      expired: wallet?.expired ?? 0,
      redeemable: maxRedeemable(available),
      protected: Math.min(available, 10_000),
      transactions: transactions.map((row) => ({
        id: row.id,
        type: row.type,
        points: row.points,
        note: row.note,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt?.toISOString() ?? null,
      })),
    },
  });
}

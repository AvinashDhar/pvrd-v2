import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  loyaltyBatches,
  loyaltyLinePoints,
  loyaltyMilestones,
  loyaltyTransactions,
  loyaltyWallets,
  newId,
  referralRewards,
  users,
} from "@/lib/db/schema";
import { activeCarpenterAssociation } from "@/lib/loyalty/carpenter";
import {
  EXPIRY_DAYS_BY_TYPE,
  PROTECTED_POINTS,
  bonusForMilestone,
  expiryDaysForUserType,
  lineEligible,
  maxRedeemable,
  milestoneThresholds,
  referralPoints,
  returnDeduction,
} from "@/lib/loyalty/rules";

async function ensureWallet(userId: string) {
  const existing = await db.select().from(loyaltyWallets).where(eq(loyaltyWallets.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const id = newId();
  await db.insert(loyaltyWallets).values({ id, userId, available: 0, redeemed: 0, expired: 0 });
  return (await db.select().from(loyaltyWallets).where(eq(loyaltyWallets.id, id)).limit(1))[0]!;
}

function addDays(from: Date, days: number) {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export async function creditPurchasePoints(input: {
  userId: string;
  userType: string;
  orderId: string;
  lines: {
    orderItemId: string;
    productId?: string | null;
    sellingRate: number;
    tradePrice: number;
    points: number;
  }[];
}) {
  const wallet = await ensureWallet(input.userId);
  const now = new Date();
  const expiresAt = addDays(now, expiryDaysForUserType(input.userType));
  let total = 0;

  for (const line of input.lines) {
    const eligible = lineEligible(line.sellingRate, line.tradePrice);
    const earned = eligible ? Math.max(0, Math.floor(line.points)) : 0;
    await db.insert(loyaltyLinePoints).values({
      id: newId(),
      userId: input.userId,
      orderId: input.orderId,
      orderItemId: line.orderItemId,
      productId: line.productId ?? null,
      pointsEarned: earned,
      pointsDeducted: 0,
      sellingRate: String(line.sellingRate),
      tradePrice: String(line.tradePrice),
      eligible,
    });
    if (earned <= 0) continue;
    total += earned;
    await db.insert(loyaltyBatches).values({
      id: newId(),
      walletId: wallet.id,
      userId: input.userId,
      pointsOriginal: earned,
      pointsRemaining: earned,
      sourceType: "purchase",
      sourceId: line.orderItemId,
      earnedAt: now,
      expiresAt,
    });
    await db.insert(loyaltyTransactions).values({
      id: newId(),
      walletId: wallet.id,
      userId: input.userId,
      type: "earn",
      points: earned,
      note: "Purchase points",
      sourceType: "purchase",
      sourceId: input.orderId,
      productId: line.productId ?? null,
      orderItemId: line.orderItemId,
      expiresAt,
    });
  }

  if (total > 0) {
    await db
      .update(loyaltyWallets)
      .set({ available: sql`${loyaltyWallets.available} + ${total}`, updatedAt: now })
      .where(eq(loyaltyWallets.id, wallet.id));
  }

  await maybeAwardReferral({
    referredId: input.userId,
    orderId: input.orderId,
    eligiblePoints: total,
  });
  await maybeAwardCarpenterAttribution({
    customerId: input.userId,
    orderId: input.orderId,
    eligiblePoints: total,
  });
  await maybeAwardMilestones(input.userId);

  return { credited: total };
}

/** Credit the associated carpenter with the same eligible purchase points (separate wallet). */
async function maybeAwardCarpenterAttribution(input: {
  customerId: string;
  orderId: string;
  eligiblePoints: number;
}) {
  if (input.eligiblePoints <= 0) return;
  const association = await activeCarpenterAssociation(input.customerId);
  if (!association) return;

  const [carpenter] = await db
    .select({ id: users.id, userType: users.userType, status: users.status })
    .from(users)
    .where(eq(users.id, association.carpenterId))
    .limit(1);
  if (!carpenter || carpenter.status !== "active") return;

  const wallet = await ensureWallet(carpenter.id);
  const now = new Date();
  const expiresAt = addDays(now, expiryDaysForUserType(carpenter.userType));
  const earned = input.eligiblePoints;

  await db.insert(loyaltyBatches).values({
    id: newId(),
    walletId: wallet.id,
    userId: carpenter.id,
    pointsOriginal: earned,
    pointsRemaining: earned,
    sourceType: "carpenter",
    sourceId: input.orderId,
    earnedAt: now,
    expiresAt,
  });
  await db.insert(loyaltyTransactions).values({
    id: newId(),
    walletId: wallet.id,
    userId: carpenter.id,
    type: "earn",
    points: earned,
    note: "Carpenter attribution from associated customer purchase",
    sourceType: "carpenter",
    sourceId: input.orderId,
    expiresAt,
  });
  await db
    .update(loyaltyWallets)
    .set({ available: sql`${loyaltyWallets.available} + ${earned}`, updatedAt: now })
    .where(eq(loyaltyWallets.id, wallet.id));
  await maybeAwardMilestones(carpenter.id);
}

async function maybeAwardReferral(input: { referredId: string; orderId: string; eligiblePoints: number }) {
  if (input.eligiblePoints <= 0) return;
  const [referred] = await db
    .select({ referredByUserId: users.referredByUserId })
    .from(users)
    .where(eq(users.id, input.referredId))
    .limit(1);
  if (!referred?.referredByUserId) return;

  const existing = await db
    .select({ id: referralRewards.id })
    .from(referralRewards)
    .where(eq(referralRewards.referredId, input.referredId))
    .limit(1);
  if (existing[0]) return;

  const award = referralPoints(input.eligiblePoints);
  if (award <= 0) return;

  const referrerWallet = await ensureWallet(referred.referredByUserId);
  const now = new Date();
  const [referrer] = await db.select({ userType: users.userType }).from(users).where(eq(users.id, referred.referredByUserId)).limit(1);
  const expiresAt = addDays(now, expiryDaysForUserType(referrer?.userType ?? "consumer"));

  await db.insert(referralRewards).values({
    id: newId(),
    referrerId: referred.referredByUserId,
    referredId: input.referredId,
    orderId: input.orderId,
    pointsAwarded: award,
    pointsClawedBack: 0,
  });
  await db.insert(loyaltyBatches).values({
    id: newId(),
    walletId: referrerWallet.id,
    userId: referred.referredByUserId,
    pointsOriginal: award,
    pointsRemaining: award,
    sourceType: "referral",
    sourceId: input.orderId,
    earnedAt: now,
    expiresAt,
  });
  await db.insert(loyaltyTransactions).values({
    id: newId(),
    walletId: referrerWallet.id,
    userId: referred.referredByUserId,
    type: "earn",
    points: award,
    note: "Referral reward (60% of first purchase)",
    sourceType: "referral",
    sourceId: input.orderId,
    expiresAt,
  });
  await db
    .update(loyaltyWallets)
    .set({ available: sql`${loyaltyWallets.available} + ${award}`, updatedAt: now })
    .where(eq(loyaltyWallets.id, referrerWallet.id));
}

export async function deductReturnPoints(input: { orderItemId: string; quantityFraction?: number }) {
  const [line] = await db
    .select()
    .from(loyaltyLinePoints)
    .where(eq(loyaltyLinePoints.orderItemId, input.orderItemId))
    .limit(1);
  if (!line || line.pointsEarned <= 0) return { deducted: 0 };

  const fraction = Math.min(1, Math.max(0, input.quantityFraction ?? 1));
  const remainingEarn = Math.max(0, line.pointsEarned - Math.floor(line.pointsDeducted / 1.5));
  const earnSlice = Math.floor(remainingEarn * fraction);
  const deduct = returnDeduction(earnSlice);
  if (deduct <= 0) return { deducted: 0 };

  const wallet = await ensureWallet(line.userId);
  const now = new Date();
  await db
    .update(loyaltyLinePoints)
    .set({ pointsDeducted: sql`${loyaltyLinePoints.pointsDeducted} + ${deduct}` })
    .where(eq(loyaltyLinePoints.id, line.id));
  await db.insert(loyaltyTransactions).values({
    id: newId(),
    walletId: wallet.id,
    userId: line.userId,
    type: "return_deduct",
    points: -deduct,
    note: "Return deduction (1.5× earned on returned line)",
    sourceType: "return",
    sourceId: line.orderId,
    productId: line.productId,
    orderItemId: line.orderItemId,
  });
  await db
    .update(loyaltyWallets)
    .set({ available: sql`GREATEST(0, ${loyaltyWallets.available} - ${deduct})`, updatedAt: now })
    .where(eq(loyaltyWallets.id, wallet.id));

  // Claw back corresponding 1× referral points from referrer for first-purchase returns.
  const [reward] = await db
    .select()
    .from(referralRewards)
    .where(and(eq(referralRewards.referredId, line.userId), eq(referralRewards.orderId, line.orderId)))
    .limit(1);
  if (reward && reward.pointsAwarded > reward.pointsClawedBack) {
    const claw = Math.min(
      reward.pointsAwarded - reward.pointsClawedBack,
      Math.floor(earnSlice * 0.6),
    );
    if (claw > 0) {
      const referrerWallet = await ensureWallet(reward.referrerId);
      await db
        .update(referralRewards)
        .set({ pointsClawedBack: sql`${referralRewards.pointsClawedBack} + ${claw}` })
        .where(eq(referralRewards.id, reward.id));
      await db.insert(loyaltyTransactions).values({
        id: newId(),
        walletId: referrerWallet.id,
        userId: reward.referrerId,
        type: "referral_clawback",
        points: -claw,
        note: "Referral clawback on first-purchase return",
        sourceType: "referral_return",
        sourceId: line.orderId,
      });
      await db
        .update(loyaltyWallets)
        .set({ available: sql`GREATEST(0, ${loyaltyWallets.available} - ${claw})`, updatedAt: now })
        .where(eq(loyaltyWallets.id, referrerWallet.id));
    }
  }

  return { deducted: deduct };
}

export async function redeemPoints(input: { userId: string; points: number; note?: string }) {
  const wallet = await ensureWallet(input.userId);
  const allowed = maxRedeemable(wallet.available);
  if (input.points <= 0 || input.points > allowed) {
    return { error: `Only ${allowed} points are redeemable (first ${PROTECTED_POINTS} are protected).` };
  }
  const now = new Date();
  await db.insert(loyaltyTransactions).values({
    id: newId(),
    walletId: wallet.id,
    userId: input.userId,
    type: "redeem",
    points: -input.points,
    note: input.note ?? "Redemption",
    sourceType: "redeem",
  });
  await db
    .update(loyaltyWallets)
    .set({
      available: sql`${loyaltyWallets.available} - ${input.points}`,
      redeemed: sql`${loyaltyWallets.redeemed} + ${input.points}`,
      updatedAt: now,
    })
    .where(eq(loyaltyWallets.id, wallet.id));
  return { redeemed: input.points };
}

async function maybeAwardMilestones(userId: string) {
  const [wallet] = await db.select().from(loyaltyWallets).where(eq(loyaltyWallets.userId, userId)).limit(1);
  if (!wallet) return;
  // Lifetime earned ≈ available + redeemed + expired (approximation without full history sum).
  const lifetime = wallet.available + wallet.redeemed + wallet.expired;
  const awarded = await db.select().from(loyaltyMilestones).where(eq(loyaltyMilestones.userId, userId));
  const have = new Set(awarded.map((row) => row.milestonePoints));
  const now = new Date();

  for (const threshold of milestoneThresholds()) {
    if (lifetime < threshold || have.has(threshold)) continue;
    // Bonus depends on retaining points (not redeeming below the protected floor relative to milestone).
    if (wallet.available < PROTECTED_POINTS) continue;
    const lakhs = threshold / 100_000;
    const bonus = bonusForMilestone(lakhs);
    await db.insert(loyaltyMilestones).values({
      id: newId(),
      userId,
      milestonePoints: threshold,
      bonusPoints: bonus,
    });
    await db.insert(loyaltyTransactions).values({
      id: newId(),
      walletId: wallet.id,
      userId,
      type: "bonus",
      points: bonus,
      note: `Milestone bonus at ${threshold} points`,
      sourceType: "milestone",
      sourceId: String(threshold),
    });
    await db
      .update(loyaltyWallets)
      .set({ available: sql`${loyaltyWallets.available} + ${bonus}`, updatedAt: now })
      .where(eq(loyaltyWallets.id, wallet.id));
  }
}

export async function expireDueBatches(now = new Date()) {
  const due = await db
    .select()
    .from(loyaltyBatches)
    .where(and(gt(loyaltyBatches.pointsRemaining, 0), sql`${loyaltyBatches.expiresAt} <= ${now}`));

  for (const batch of due) {
    const points = batch.pointsRemaining;
    await db.update(loyaltyBatches).set({ pointsRemaining: 0 }).where(eq(loyaltyBatches.id, batch.id));
    await db.insert(loyaltyTransactions).values({
      id: newId(),
      walletId: batch.walletId,
      userId: batch.userId,
      type: "expire",
      points: -points,
      note: "Points expired",
      sourceType: "expiry",
      sourceId: batch.id,
    });
    await db
      .update(loyaltyWallets)
      .set({
        available: sql`GREATEST(0, ${loyaltyWallets.available} - ${points})`,
        expired: sql`${loyaltyWallets.expired} + ${points}`,
        updatedAt: now,
      })
      .where(eq(loyaltyWallets.id, batch.walletId));
  }
  return { expiredBatches: due.length };
}

export { EXPIRY_DAYS_BY_TYPE, PROTECTED_POINTS, maxRedeemable };

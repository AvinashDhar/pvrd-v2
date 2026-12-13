import { isLoyaltyEligible } from "@/lib/pricing";

/** 100 loyalty points = ₹1 */
export const POINTS_PER_RUPEE = 100;
export const RUPEE_PER_POINT = 0.01;

/** First 10,000 points are protected and cannot be redeemed. */
export const PROTECTED_POINTS = 10_000;

/** Referrer receives 60% of referred customer's eligible points on first purchase only. */
export const REFERRAL_SHARE = 0.6;

/** On return, deduct 1.5× points originally earned on the returned line. */
export const RETURN_DEDUCTION_MULTIPLIER = 1.5;

/** Carpenter↔customer association validity (days). Code itself is permanent. */
export const CARPENTER_ASSOCIATION_DAYS = 30;

/** Retailer points expire after 90 days. Other types TBD — default 365 until confirmed. */
export const EXPIRY_DAYS_BY_TYPE: Record<string, number> = {
  retailer: 90,
  contractor: 180,
  consumer: 365,
};

export function expiryDaysForUserType(userType: string) {
  return EXPIRY_DAYS_BY_TYPE[userType] ?? 365;
}

export function maxRedeemable(available: number) {
  return Math.max(0, available - PROTECTED_POINTS);
}

export function returnDeduction(pointsEarned: number) {
  return Math.round(pointsEarned * RETURN_DEDUCTION_MULTIPLIER);
}

export function referralPoints(eligiblePoints: number) {
  return Math.floor(eligiblePoints * REFERRAL_SHARE);
}

/**
 * Bonus: 1,000 points per 1 lakh earned retained (not redeemed).
 * At 5 lakh, an additional 1,000 (total 6,000 for that milestone).
 */
export function bonusForMilestone(milestoneLakhs: number) {
  const base = milestoneLakhs * 1000;
  return milestoneLakhs >= 5 ? base + 1000 : base;
}

export function milestoneThresholds() {
  return [100_000, 200_000, 300_000, 400_000, 500_000, 1_000_000] as const;
}

export function lineEligible(sellingRate: number, tradePrice: number) {
  return isLoyaltyEligible(sellingRate, tradePrice);
}

/**
 * Generate permanent 8-char carpenter code: first 4 letters of name + last 4 digits of mobile.
 * Example: Ritesh Kumar + …3210 → RITE3210
 */
export function generateCarpenterCode(name: string, mobile: string) {
  const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase().padEnd(4, "X").slice(0, 4);
  const digits = mobile.replace(/\D/g, "").padStart(4, "0").slice(-4);
  return `${letters}${digits}`;
}

export function generateReferralCode(seed: string) {
  return seed.replace(/-/g, "").slice(0, 8).toUpperCase();
}

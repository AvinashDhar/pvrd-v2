import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { carpenterAssociations, newId, users } from "@/lib/db/schema";
import { CARPENTER_ASSOCIATION_DAYS } from "@/lib/loyalty/rules";

function addDays(from: Date, days: number) {
  const next = new Date(from);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Renew or create a 30-day customer↔carpenter association using the permanent carpenter code. */
export async function associateCarpenterCode(customerId: string, carpenterCode: string) {
  const code = carpenterCode.trim().toUpperCase();
  if (!code) return { error: "Enter a carpenter code." };

  const [carpenter] = await db
    .select({ id: users.id, carpenterCode: users.carpenterCode, userType: users.userType, status: users.status })
    .from(users)
    .where(eq(users.carpenterCode, code))
    .limit(1);
  if (!carpenter || carpenter.userType !== "contractor") {
    return { error: "That carpenter code was not found." };
  }
  if (carpenter.status !== "active") {
    return { error: "That carpenter account is not active." };
  }
  if (carpenter.id === customerId) {
    return { error: "You cannot associate your own carpenter code." };
  }

  const now = new Date();
  const expiresAt = addDays(now, CARPENTER_ASSOCIATION_DAYS);
  await db.insert(carpenterAssociations).values({
    id: newId(),
    customerId,
    carpenterId: carpenter.id,
    carpenterCode: code,
    startedAt: now,
    expiresAt,
  });
  return { carpenterId: carpenter.id, expiresAt };
}

export async function activeCarpenterAssociation(customerId: string) {
  const [row] = await db
    .select()
    .from(carpenterAssociations)
    .where(and(eq(carpenterAssociations.customerId, customerId), gt(carpenterAssociations.expiresAt, new Date())))
    .orderBy(desc(carpenterAssociations.startedAt))
    .limit(1);
  return row ?? null;
}

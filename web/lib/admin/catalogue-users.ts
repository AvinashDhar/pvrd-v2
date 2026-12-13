import { and, count, desc, eq, like, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { accountStatuses, admins, loyaltyWallets, quotations, userSessions, userTypes, users, type AccountStatus, type UserType } from "@/lib/db/schema";
import { normalizeMobile } from "@/lib/auth/access";
import { hashPassword } from "@/lib/auth/password";
import { cleanEmail, cleanGst, registerCatalogueAccount, uniqueCarpenterCode } from "@/lib/auth/catalogue-account";
import { removeStoredImage } from "@/lib/storage/images";

type Failure = { error: string; field?: string };

function fail(error: string, field?: string): Failure {
  return field ? { error, field } : { error };
}

function optionalText(value: unknown, max: number, label: string, field: string): Failure | { value: string | null } {
  const text = String(value ?? "").trim();
  if (text.length > max) return fail(`${label} must be ${max} characters or fewer.`, field);
  return { value: text || null };
}

export function presentCatalogueUser(
  user: typeof users.$inferSelect,
  extra?: { createdByName?: string | null; quotations?: number; loyaltyAvailable?: number | null },
) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile,
    whatsapp: user.whatsapp,
    userType: user.userType,
    status: user.status,
    state: user.state,
    city: user.city,
    pinCode: user.pinCode,
    addressLine1: user.addressLine1,
    addressLine2: user.addressLine2,
    businessName: user.businessName,
    gstNumber: user.gstNumber,
    photoUrl: user.photoUrl,
    visitingCardUrl: user.visitingCardUrl,
    carpenterCode: user.carpenterCode,
    referralCode: user.referralCode,
    blockReason: user.blockReason,
    createdByName: extra?.createdByName ?? null,
    quotations: extra?.quotations ?? 0,
    loyaltyAvailable: extra?.loyaltyAvailable ?? null,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function catalogueUserSummary() {
  const [totals] = await db
    .select({
      total: count(),
      retailers: sql<number>`sum(case when ${users.userType} = 'retailer' then 1 else 0 end)`,
      contractors: sql<number>`sum(case when ${users.userType} = 'contractor' then 1 else 0 end)`,
      consumers: sql<number>`sum(case when ${users.userType} = 'consumer' then 1 else 0 end)`,
      pending: sql<number>`sum(case when ${users.status} = 'pending' then 1 else 0 end)`,
    })
    .from(users);
  return {
    total: Number(totals?.total ?? 0),
    retailers: Number(totals?.retailers ?? 0),
    contractors: Number(totals?.contractors ?? 0),
    consumers: Number(totals?.consumers ?? 0),
    pending: Number(totals?.pending ?? 0),
  };
}

export async function listCatalogueUsers(filters: { q?: string; type?: string; status?: string }) {
  const q = filters.q?.trim() ?? "";
  const type = userTypes.find((item) => item === filters.type);
  const status = accountStatuses.find((item) => item === filters.status);
  const where: SQL[] = [];
  if (q) {
    const term = `%${q.replace(/[%_]/g, "")}%`;
    where.push(or(like(users.name, term), like(users.mobile, term), like(users.email, term), like(users.city, term), like(users.businessName, term))!);
  }
  if (type) where.push(eq(users.userType, type));
  if (status) where.push(eq(users.status, status));

  const rows = await db
    .select()
    .from(users)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(150);

  return rows.map((user) => presentCatalogueUser(user));
}

export async function getCatalogueUser(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) return null;
  const [creator, quotationCount, wallet] = await Promise.all([
    user.createdByAdminId
      ? db.select({ name: admins.name }).from(admins).where(eq(admins.id, user.createdByAdminId)).limit(1).then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    db
      .select({ total: count() })
      .from(quotations)
      .where(eq(quotations.userId, user.id))
      .then((rows) => Number(rows[0]?.total ?? 0)),
    db
      .select({ available: loyaltyWallets.available })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.userId, user.id))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);
  return presentCatalogueUser(user, {
    createdByName: creator?.name ?? null,
    quotations: quotationCount,
    loyaltyAvailable: wallet ? Number(wallet.available) : null,
  });
}

export async function createCatalogueUser(
  input: {
    name?: string;
    mobile?: string;
    email?: string;
    city?: string;
    password?: string;
    userType?: string;
    businessName?: string;
    gstNumber?: string;
  },
  createdByAdminId: string,
) {
  return registerCatalogueAccount({
    name: input.name ?? "",
    mobile: input.mobile ?? "",
    email: cleanEmail(input.email ?? ""),
    city: input.city ?? "",
    password: input.password ?? "",
    confirm: input.password ?? "",
    userType: input.userType ?? "",
    businessName: input.businessName ?? "",
    gstNumber: input.gstNumber ?? "",
    createdByAdminId,
  });
}

export async function updateCatalogueUser(id: string, input: Record<string, unknown>): Promise<Failure | { ok: true }> {
  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) return fail("That user is no longer available.");

  const name = String(input.name ?? "").trim();
  const mobile = normalizeMobile(String(input.mobile ?? ""));
  const email = cleanEmail(String(input.email ?? ""));
  const city = String(input.city ?? "").trim();
  const userType = String(input.userType ?? "");
  const password = String(input.password ?? "");
  const whatsapp = optionalText(input.whatsapp, 32, "WhatsApp number", "whatsapp");
  const state = optionalText(input.state, 120, "State", "state");
  const pinCode = optionalText(input.pinCode, 12, "PIN code", "pinCode");
  const addressLine1 = optionalText(input.addressLine1, 255, "Address line 1", "addressLine1");
  const addressLine2 = optionalText(input.addressLine2, 255, "Address line 2", "addressLine2");
  if ("error" in whatsapp) return whatsapp;
  if ("error" in state) return state;
  if ("error" in pinCode) return pinCode;
  if ("error" in addressLine1) return addressLine1;
  if ("error" in addressLine2) return addressLine2;

  if (name.length < 2) return fail("Enter the full name.", "name");
  if (name.length > 160) return fail("Name must be 160 characters or fewer.", "name");
  if (!mobile) return fail("Enter a valid 10-digit mobile number.", "mobile");
  if (email === undefined) return fail("Enter a valid email, or leave it blank.", "email");
  if (email && email.length > 255) return fail("Email must be 255 characters or fewer.", "email");
  if (city.length < 2) return fail("Enter the city.", "city");
  if (city.length > 120) return fail("City must be 120 characters or fewer.", "city");
  if (!userTypes.includes(userType as UserType)) return fail("Choose retailer, contractor, or consumer.", "userType");

  const businessName = String(input.businessName ?? "").trim();
  const gstNumber = cleanGst(String(input.gstNumber ?? ""));
  if (userType === "retailer") {
    if (businessName.length < 2) return fail("Enter the business name.", "businessName");
    if (businessName.length > 160) return fail("Business name must be 160 characters or fewer.", "businessName");
  } else if (businessName.length > 160) {
    return fail("Business name must be 160 characters or fewer.", "businessName");
  }
  if (gstNumber === undefined) return fail("Enter a valid 15-character GST number, or leave it blank.", "gstNumber");
  if (password && (password.length < 8 || password.length > 128)) return fail("Use a password of 8 to 128 characters.", "password");

  const [mobileTaken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.mobile, mobile), ne(users.id, id)))
    .limit(1);
  if (mobileTaken) return fail("Another account already uses this mobile number.", "mobile");
  if (email) {
    const [emailTaken] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), ne(users.id, id)))
      .limit(1);
    if (emailTaken) return fail("Another account already uses this email.", "email");
  }

  const carpenterCode =
    userType === "contractor" && !current.carpenterCode ? await uniqueCarpenterCode(name, mobile) : current.carpenterCode;

  await db
    .update(users)
    .set({
      name,
      mobile,
      email,
      city,
      whatsapp: whatsapp.value,
      state: state.value,
      pinCode: pinCode.value,
      addressLine1: addressLine1.value,
      addressLine2: addressLine2.value,
      userType: userType as UserType,
      businessName: businessName || null,
      gstNumber,
      carpenterCode,
      ...(password ? { passwordHash: hashPassword(password) } : {}),
    })
    .where(eq(users.id, id));

  if (password) await db.delete(userSessions).where(eq(userSessions.userId, id));
  return { ok: true };
}

export async function setCatalogueUserStatus(id: string, status: string, reason: string): Promise<Failure | { ok: true; message: string }> {
  if (!accountStatuses.includes(status as AccountStatus)) return fail("Choose a valid account status.", "status");
  if (status === "blocked" && reason.trim().length < 3) return fail("A block needs a short reason.", "reason");
  const [current] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!current) return fail("That user is no longer available.");

  await db
    .update(users)
    .set({
      status: status as AccountStatus,
      blockReason: status === "blocked" ? reason.trim() : null,
    })
    .where(eq(users.id, id));

  if (status !== "active") {
    await db.delete(userSessions).where(eq(userSessions.userId, id));
  }

  if (status === "blocked") return { ok: true, message: "Account blocked. They are signed out and cannot sign in." };
  if (status === "inactive") return { ok: true, message: "Account deactivated. They are signed out until you activate them." };
  if (status === "pending") return { ok: true, message: "Account is waiting for approval." };
  return { ok: true, message: "Account is active and can sign in." };
}

export async function deleteCatalogueUserRecord(id: string): Promise<Failure | { ok: true }> {
  const [user] = await db
    .select({
      photoUrl: users.photoUrl,
      photoKey: users.photoKey,
      visitingCardUrl: users.visitingCardUrl,
      visitingCardKey: users.visitingCardKey,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!user) return fail("That user is no longer available.");
  await db.delete(users).where(eq(users.id, id));
  await removeStoredImage(user.photoUrl, user.photoKey);
  await removeStoredImage(user.visitingCardUrl, user.visitingCardKey);
  return { ok: true };
}

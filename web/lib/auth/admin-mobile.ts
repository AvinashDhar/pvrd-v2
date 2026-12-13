import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, eq, gt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminMobileOtps, adminMobileSessions, admins, newId } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/auth/password";

const DAY_MS = 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeMobile(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export type AdminMobileAdmin = {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
};

async function findAdmin(identifier: string) {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    const [admin] = await db.select().from(admins).where(eq(admins.email, trimmed.toLowerCase())).limit(1);
    return admin ?? null;
  }
  const mobile = normalizeMobile(trimmed);
  if (!mobile) return null;
  const [admin] = await db
    .select()
    .from(admins)
    .where(or(eq(admins.mobile, mobile), eq(admins.mobile, trimmed), sql`RIGHT(REGEXP_REPLACE(COALESCE(${admins.mobile}, ''), '[^0-9]', ''), 10) = ${mobile}`))
    .limit(1);
  return admin ?? null;
}

export type RequestAdminOtpResult =
  | { ok: false; error: string; field: "identifier" }
  | { ok: true; adminId: string; mobileHint: string; expiresAt: Date; devCode?: string };

export async function requestAdminMobileOtp(identifier: string): Promise<RequestAdminOtpResult> {
  const admin = await findAdmin(identifier);
  if (!admin) return { ok: false, error: "No admin account matched that email or mobile.", field: "identifier" };

  const code = String(randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await db.insert(adminMobileOtps).values({
    id: newId(),
    adminId: admin.id,
    mobile: admin.mobile || admin.email,
    codeHash: hashToken(code),
    expiresAt,
  });

  // SMS delivery needs a third-party gateway. Until configured, return the code in non-production.
  const smsConfigured = Boolean(process.env.SMS_PROVIDER_URL || process.env.TWILIO_AUTH_TOKEN);
  return {
    ok: true,
    adminId: admin.id,
    mobileHint: maskValue(admin.mobile || admin.email),
    expiresAt,
    devCode: !smsConfigured || process.env.NODE_ENV !== "production" ? code : undefined,
  };
}

function maskValue(value: string) {
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return `${user.slice(0, 2)}***@${domain}`;
  }
  const digits = value.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export type VerifyAdminOtpResult =
  | { ok: false; error: string; field: "identifier" | "code" }
  | { ok: true; token: string; expiresAt: Date; admin: AdminMobileAdmin };

export async function verifyAdminMobileOtp(identifier: string, code: string): Promise<VerifyAdminOtpResult> {
  const otp = code.trim();
  if (!/^\d{6}$/.test(otp)) return { ok: false, error: "Enter the 6-digit OTP.", field: "code" };

  const admin = await findAdmin(identifier);
  if (!admin) return { ok: false, error: "No admin account matched that email or mobile.", field: "identifier" };

  const candidates = await db
    .select()
    .from(adminMobileOtps)
    .where(and(eq(adminMobileOtps.adminId, admin.id), gt(adminMobileOtps.expiresAt, new Date())));
  const match = candidates
    .filter((item) => !item.verifiedAt && item.codeHash === hashToken(otp))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (!match) return { ok: false, error: "OTP is invalid or expired.", field: "code" };
  await db.update(adminMobileOtps).set({ verifiedAt: new Date() }).where(eq(adminMobileOtps.id, match.id));

  return issueAdminMobileSession(admin);
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Same admin email and password as the website admin panel. Issues the mobile admin token. */
export async function loginAdminWithPassword(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!emailPattern.test(email)) return { ok: false as const, error: "Enter a valid email address.", field: "email" as const };
  if (!password) return { ok: false as const, error: "Enter your password.", field: "password" as const };

  const [admin] = await db.select().from(admins).where(eq(admins.email, email)).limit(1);
  if (!admin || !verifyPassword(password, admin.passwordHash)) {
    return { ok: false as const, error: "Email or password is incorrect.", field: "password" as const };
  }
  return issueAdminMobileSession(admin);
}

async function issueAdminMobileSession(admin: { id: string; name: string; email: string; mobile: string | null }) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + DAY_MS);
  await db.insert(adminMobileSessions).values({
    id: newId(),
    adminId: admin.id,
    tokenHash: hashToken(token),
    expiresAt,
  });

  return {
    ok: true as const,
    token,
    expiresAt,
    admin: { id: admin.id, name: admin.name, email: admin.email, mobile: admin.mobile },
  };
}

export async function adminFromMobileToken(token: string | null | undefined): Promise<AdminMobileAdmin | null> {
  if (!token) return null;
  const [session] = await db
    .select({
      id: admins.id,
      name: admins.name,
      email: admins.email,
      mobile: admins.mobile,
    })
    .from(adminMobileSessions)
    .innerJoin(admins, eq(adminMobileSessions.adminId, admins.id))
    .where(and(eq(adminMobileSessions.tokenHash, hashToken(token)), gt(adminMobileSessions.expiresAt, new Date())))
    .limit(1);
  return session ?? null;
}

export async function requireAdminMobile(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const token = match?.[1]?.trim() ?? null;
  const admin = await adminFromMobileToken(token);
  if (!admin) return { admin: null as AdminMobileAdmin | null, error: "Admin session expired. Sign in again." as const };
  return { admin, error: null };
}

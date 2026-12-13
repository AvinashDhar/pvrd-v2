import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { settings, type CompanySocial } from "@/lib/db/schema";

export type CompanySettings = {
  companyName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  logoUrl: string | null;
  showRates: boolean;
  instagram: string;
  facebook: string;
  youtube: string;
};

export const defaultCompanySettings: CompanySettings = {
  companyName: "OM PVRD",
  tagline: "Premium Hardware Fittings",
  email: "",
  phone: "070047 27925",
  website: "https://ompvrd.com",
  address: "K D N SINGH GALI, Bye Pass Rd, Chas, Bokaro Steel City, Jharkhand 827013",
  logoUrl: null,
  showRates: true,
  instagram: "https://instagram.com/ompvrd",
  facebook: "https://facebook.com/ompvrd",
  youtube: "https://youtube.com/@ompvrd",
};

function errorTexts(error: unknown): string[] {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message);
      const code = (current as { code?: unknown }).code;
      if (typeof code === "string") parts.push(code);
      current = current.cause;
    } else if (typeof current === "object") {
      const msg = (current as { message?: unknown }).message;
      const code = (current as { code?: unknown }).code;
      if (typeof msg === "string") parts.push(msg);
      if (typeof code === "string") parts.push(code);
      current = (current as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  return parts;
}

export function isMissingShowRatesError(error: unknown) {
  const text = errorTexts(error).join(" ");
  return /show_rates/i.test(text) && (/unknown column/i.test(text) || /ER_BAD_FIELD_ERROR/i.test(text));
}

let columnEnsured = false;
let alterUnavailable = false;

export async function ensureShowRatesColumn() {
  if (columnEnsured) return true;
  if (alterUnavailable) return false;
  try {
    await db.execute(sql`ALTER TABLE \`settings\` ADD COLUMN \`show_rates\` boolean NOT NULL DEFAULT true`);
    columnEnsured = true;
    return true;
  } catch (error) {
    const text = errorTexts(error).join(" ");
    if (/duplicate column|ER_DUP_FIELDNAME/i.test(text)) {
      columnEnsured = true;
      return true;
    }
    alterUnavailable = true;
    return false;
  }
}

function mapSettingsRow(row: {
  companyName: string;
  tagline: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  logoUrl: string | null;
  showRates?: boolean | null;
  social: CompanySocial | null;
}): CompanySettings {
  const social = (row.social ?? {}) as CompanySocial;
  const resolvedShowRates =
    typeof row.showRates === "boolean"
      ? row.showRates
      : typeof social.showRates === "boolean"
        ? social.showRates
        : true;
  return {
    companyName: row.companyName,
    tagline: row.tagline ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    website: row.website ?? "",
    address: row.address ?? "",
    logoUrl: row.logoUrl,
    showRates: resolvedShowRates,
    instagram: social.instagram ?? "",
    facebook: social.facebook ?? "",
    youtube: social.youtube ?? "",
  };
}

export const getCompanySettings = cache(async function getCompanySettings(): Promise<CompanySettings> {
  try {
    const [row] = await db.select().from(settings).where(eq(settings.id, "company")).limit(1);
    if (!row) return defaultCompanySettings;
    return mapSettingsRow(row);
  } catch (error) {
    if (!isMissingShowRatesError(error)) throw error;
    if (await ensureShowRatesColumn()) {
      const [row] = await db.select().from(settings).where(eq(settings.id, "company")).limit(1);
      if (!row) return defaultCompanySettings;
      return mapSettingsRow(row);
    }
    const [row] = await db
      .select({
        companyName: settings.companyName,
        tagline: settings.tagline,
        email: settings.email,
        phone: settings.phone,
        website: settings.website,
        address: settings.address,
        logoUrl: settings.logoUrl,
        social: settings.social,
      })
      .from(settings)
      .where(eq(settings.id, "company"))
      .limit(1);
    if (!row) return defaultCompanySettings;
    return mapSettingsRow(row);
  }
});

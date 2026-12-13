"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { defaultCompanySettings, ensureShowRatesColumn } from "@/lib/db/company";
import { activityLogs, settings, type CompanySocial } from "@/lib/db/schema";
import { getAdminSession } from "@/lib/auth/session";
import { removeStoredImage, storeImage } from "@/lib/storage/images";
import { formError } from "@/lib/forms";

const optionalUrl = z.union([z.literal(""), z.string().trim().url()]);

const companySchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required").max(120),
  tagline: z.string().trim().max(160),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((value) => value === "" || /^[0-9+()\-\s]{6,40}$/.test(value), "Enter a valid contact number."),
  website: optionalUrl,
  address: z.string().trim().max(300),
  instagram: z.string().trim().max(200),
  facebook: z.string().trim().max(200),
  youtube: z.string().trim().max(200),
  logoUrl: z.string().trim().max(500),
  showRates: z.boolean(),
});

export type SettingsState = { error?: string; field?: string; logoUrl?: string | null; showRates?: boolean } | null;

function revalidateRatesPaths() {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/products/[id]", "page");
  revalidatePath("/categories");
  revalidatePath("/brands");
  revalidatePath("/favourites");
  revalidatePath("/quotations/bucket");
  revalidatePath("/quotations");
  revalidatePath("/quotations/[id]", "page");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/products");
}

export async function saveCompanySettings(_previous: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await getAdminSession();
  if (!session) return formError("Sign in again to save settings.");

  const rawShowRates = formData.get("showRates");
  const showRates = rawShowRates === "on" || rawShowRates === "true" || rawShowRates === "1";

  const parsed = companySchema.safeParse({
    companyName: formData.get("companyName"),
    tagline: formData.get("tagline"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    website: formData.get("website"),
    address: formData.get("address"),
    instagram: formData.get("instagram"),
    facebook: formData.get("facebook"),
    youtube: formData.get("youtube"),
    logoUrl: formData.get("logoUrl") ?? "",
    showRates,
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    return formError(issue?.message ?? "Check the form and try again.", typeof field === "string" ? field : undefined);
  }

  const hasShowRatesCol = await ensureShowRatesColumn();

  const [existing] = await db.select({ logoKey: settings.logoKey }).from(settings).where(eq(settings.id, "company")).limit(1);
  let logoUrl = parsed.data.logoUrl || null;
  let logoKey = existing?.logoKey ?? null;
  const previousLogo = logoUrl;
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    try {
      const stored = await storeImage(logo, { folder: "company" });
      logoUrl = stored.url;
      logoKey = stored.key;
    } catch (error) {
      return formError(error instanceof Error ? error.message : "Logo upload failed.", "logo");
    }
  }

  const social: CompanySocial = {
    instagram: parsed.data.instagram,
    facebook: parsed.data.facebook,
    youtube: parsed.data.youtube,
    ...(hasShowRatesCol ? {} : { showRates: parsed.data.showRates }),
  };

  const baseValues = {
    companyName: parsed.data.companyName,
    tagline: parsed.data.tagline || null,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
    website: parsed.data.website || null,
    address: parsed.data.address || null,
    logoUrl,
    logoKey,
    social,
  };

  if (hasShowRatesCol) {
    const values = { ...baseValues, showRates: parsed.data.showRates };
    await db.insert(settings).values({ id: "company", ...values }).onDuplicateKeyUpdate({ set: values });
  } else {
    await db
      .insert(settings)
      .values({ id: "company", ...baseValues } as typeof settings.$inferInsert)
      .onDuplicateKeyUpdate({ set: baseValues });
  }

  if (previousLogo && previousLogo !== logoUrl) await removeStoredImage(previousLogo, existing?.logoKey);

  await db.insert(activityLogs).values({
    title: `${session.name} updated company settings`,
    entityType: "settings",
    entityId: "company",
  });

  revalidateRatesPaths();
  return { logoUrl, showRates: parsed.data.showRates };
}

export async function toggleShowRates(nextShowRates: boolean): Promise<{ ok: true; showRates: boolean } | { ok: false; error: string }> {
  const session = await getAdminSession();
  if (!session) return { ok: false, error: "Sign in again to update rate visibility." };

  const hasShowRatesCol = await ensureShowRatesColumn();

  if (hasShowRatesCol) {
    await db
      .insert(settings)
      .values({
        id: "company",
        companyName: defaultCompanySettings.companyName,
        tagline: defaultCompanySettings.tagline,
        phone: defaultCompanySettings.phone,
        website: defaultCompanySettings.website,
        address: defaultCompanySettings.address,
        showRates: nextShowRates,
        social: {
          instagram: defaultCompanySettings.instagram,
          facebook: defaultCompanySettings.facebook,
          youtube: defaultCompanySettings.youtube,
        },
      })
      .onDuplicateKeyUpdate({ set: { showRates: nextShowRates } });
  } else {
    const [existing] = await db
      .select({ social: settings.social })
      .from(settings)
      .where(eq(settings.id, "company"))
      .limit(1);
    const nextSocial: CompanySocial = {
      ...(existing?.social ?? {
        instagram: defaultCompanySettings.instagram,
        facebook: defaultCompanySettings.facebook,
        youtube: defaultCompanySettings.youtube,
      }),
      showRates: nextShowRates,
    };
    await db
      .insert(settings)
      .values({
        id: "company",
        companyName: defaultCompanySettings.companyName,
        tagline: defaultCompanySettings.tagline,
        phone: defaultCompanySettings.phone,
        website: defaultCompanySettings.website,
        address: defaultCompanySettings.address,
        social: nextSocial,
      } as typeof settings.$inferInsert)
      .onDuplicateKeyUpdate({ set: { social: nextSocial } });
  }

  await db.insert(activityLogs).values({
    title: `${session.name} turned public product rates ${nextShowRates ? "on" : "off"}`,
    entityType: "settings",
    entityId: "company",
  });

  revalidateRatesPaths();
  return { ok: true, showRates: nextShowRates };
}

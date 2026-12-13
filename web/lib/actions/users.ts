"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { accountStatuses, userSessions, userTypes, users, type AccountStatus, type UserType } from "@/lib/db/schema";
import { normalizeMobile } from "@/lib/auth/access";
import { hashPassword } from "@/lib/auth/password";
import { getAdminSession } from "@/lib/auth/session";
import { cleanEmail, cleanGst, registerCatalogueAccount, uniqueCarpenterCode } from "@/lib/auth/catalogue-account";
import { flash } from "@/lib/flash";
import { removeStoredImage, storeImage } from "@/lib/storage/images";
import { formError, type ActionNotice, type FormState } from "@/lib/forms";

async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/login/admin");
  return session;
}

export type CreateUserState = ActionNotice | null;

export async function createAdminCatalogueUser(
  _prev: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  const session = await requireAdmin();
  const password = String(formData.get("password") ?? "");
  const visitingCard = formData.get("visitingCard");
  const result = await registerCatalogueAccount({
    name: String(formData.get("name") ?? ""),
    mobile: String(formData.get("mobile") ?? ""),
    email: cleanEmail(String(formData.get("email") ?? "")),
    city: String(formData.get("city") ?? ""),
    password,
    confirm: password,
    userType: String(formData.get("userType") ?? ""),
    businessName: String(formData.get("businessName") ?? ""),
    gstNumber: String(formData.get("gstNumber") ?? ""),
    visitingCard: visitingCard instanceof File ? visitingCard : null,
    createdByAdminId: session.id,
  });
  if ("error" in result) return formError(result.error, result.field);
  revalidatePath("/admin/users");
  return {
    message: `Account created and activated (${result.userType}). Creator Admin recorded.`,
  };
}

function optionalText(
  value: FormDataEntryValue | null,
  max: number,
  label: string,
  field: string,
): { error: string; field: string } | { value: string | null } {
  const text = String(value ?? "").trim();
  if (text.length > max) return { error: `${label} must be ${max} characters or fewer.`, field };
  return { value: text || null };
}

export async function updateAdminUser(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) return formError("That user is no longer available.");

  const name = String(formData.get("name") ?? "").trim();
  const mobile = normalizeMobile(String(formData.get("mobile") ?? ""));
  const email = cleanEmail(String(formData.get("email") ?? ""));
  const city = String(formData.get("city") ?? "").trim();
  const userType = String(formData.get("userType") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const whatsapp = optionalText(formData.get("whatsapp"), 32, "WhatsApp number", "whatsapp");
  const state = optionalText(formData.get("state"), 120, "State", "state");
  const pinCode = optionalText(formData.get("pinCode"), 12, "PIN code", "pinCode");
  const addressLine1 = optionalText(formData.get("addressLine1"), 255, "Address line 1", "addressLine1");
  const addressLine2 = optionalText(formData.get("addressLine2"), 255, "Address line 2", "addressLine2");
  if ("error" in whatsapp) return formError(whatsapp.error, whatsapp.field);
  if ("error" in state) return formError(state.error, state.field);
  if ("error" in pinCode) return formError(pinCode.error, pinCode.field);
  if ("error" in addressLine1) return formError(addressLine1.error, addressLine1.field);
  if ("error" in addressLine2) return formError(addressLine2.error, addressLine2.field);

  if (name.length < 2) return formError("Enter the full name.", "name");
  if (name.length > 160) return formError("Name must be 160 characters or fewer.", "name");
  if (!mobile) return formError("Enter a valid 10-digit mobile number.", "mobile");
  if (email === undefined) return formError("Enter a valid email, or leave it blank.", "email");
  if (email && email.length > 255) return formError("Email must be 255 characters or fewer.", "email");
  if (city.length < 2) return formError("Enter the city.", "city");
  if (city.length > 120) return formError("City must be 120 characters or fewer.", "city");
  if (!userTypes.includes(userType as UserType)) return formError("Choose retailer, contractor, or consumer.", "userType");
  const businessName = String(formData.get("businessName") ?? "").trim();
  const gstNumber = cleanGst(String(formData.get("gstNumber") ?? ""));
  if (userType === "retailer") {
    if (businessName.length < 2) return formError("Enter the business name.", "businessName");
    if (businessName.length > 160) return formError("Business name must be 160 characters or fewer.", "businessName");
  } else if (businessName.length > 160) {
    return formError("Business name must be 160 characters or fewer.", "businessName");
  }
  if (gstNumber === undefined) return formError("Enter a valid 15-character GST number, or leave it blank.", "gstNumber");
  if (password || confirm) {
    if (password.length < 8 || password.length > 128) return formError("Use a password of 8 to 128 characters.", "password");
    if (password !== confirm) return formError("The passwords do not match.", "confirm");
  }

  const [mobileTaken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.mobile, mobile), ne(users.id, id)))
    .limit(1);
  if (mobileTaken) return formError("Another account already uses this mobile number.", "mobile");
  if (email) {
    const [emailTaken] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), ne(users.id, id)))
      .limit(1);
    if (emailTaken) return formError("Another account already uses this email.", "email");
  }

  const photoEntry = formData.get("photo");
  const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;
  const cardEntry = formData.get("visitingCard");
  const visitingCard = cardEntry instanceof File && cardEntry.size > 0 ? cardEntry : null;
  let photoUrl = current.photoUrl;
  let photoKey = current.photoKey;
  let visitingCardUrl = current.visitingCardUrl;
  let visitingCardKey = current.visitingCardKey;
  let stored: { url: string; key: string } | null = null;
  let card: { url: string; key: string } | null = null;
  if (photo) {
    try {
      stored = await storeImage(photo, { folder: "users", id });
      photoUrl = stored.url;
      photoKey = stored.key;
    } catch (error) {
      return formError(error instanceof Error ? error.message : "The photo could not be saved.", "photo");
    }
  }
  if (visitingCard) {
    try {
      card = await storeImage(visitingCard, { folder: "users", id });
      visitingCardUrl = card.url;
      visitingCardKey = card.key;
    } catch (error) {
      if (stored) await removeStoredImage(stored.url, stored.key);
      return formError(error instanceof Error ? error.message : "The visiting card could not be saved.", "visitingCard");
    }
  }

  const carpenterCode =
    userType === "contractor" && !current.carpenterCode ? await uniqueCarpenterCode(name, mobile) : current.carpenterCode;

  try {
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
        photoUrl,
        photoKey,
        businessName: businessName || null,
        gstNumber,
        visitingCardUrl,
        visitingCardKey,
        carpenterCode,
        ...(password ? { passwordHash: hashPassword(password) } : {}),
      })
      .where(eq(users.id, id));
  } catch (error) {
    if (stored) await removeStoredImage(stored.url, stored.key);
    if (card) await removeStoredImage(card.url, card.key);
    const duplicate = error instanceof Error ? error.message : "";
    if (/mobile/i.test(duplicate)) return formError("Another account already uses this mobile number.", "mobile");
    if (/email/i.test(duplicate)) return formError("Another account already uses this email.", "email");
    return formError("The account could not be saved.");
  }

  if (stored) await removeStoredImage(current.photoUrl, current.photoKey);
  if (card) await removeStoredImage(current.visitingCardUrl, current.visitingCardKey);
  if (password) await db.delete(userSessions).where(eq(userSessions.userId, id));

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
  const changed = password ? "Profile saved and the password was changed. They will need to sign in again." : "Profile saved.";
  await flash("success", changed);
  redirect(`/admin/users/${id}`);
}

export async function setUserStatus(formData: FormData): Promise<ActionNotice | void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!accountStatuses.includes(status as AccountStatus)) return { error: "Choose a valid account status." };
  if (status === "blocked" && reason.length < 3) {
    return { error: "A block needs a short reason." };
  }
  const [current] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!current) return { error: "That user is no longer available." };

  await db
    .update(users)
    .set({
      status: status as AccountStatus,
      blockReason: status === "blocked" ? reason : null,
    })
    .where(eq(users.id, id));

  if (status !== "active") {
    await db.delete(userSessions).where(eq(userSessions.userId, id));
  }

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
  if (status === "blocked") return { message: "Account blocked. They are signed out and cannot sign in." };
  if (status === "inactive") return { message: "Account deactivated. They are signed out until you activate them." };
  if (status === "pending") return { message: "Account is waiting for approval." };
  return { message: "Account is active and can sign in." };
}

export async function deleteCatalogueUser(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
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
  if (!user) return { error: "That user is no longer available." };

  await db.delete(users).where(eq(users.id, id));
  await removeStoredImage(user.photoUrl, user.photoKey);
  await removeStoredImage(user.visitingCardUrl, user.visitingCardKey);
  revalidatePath("/admin/users");
  await flash("success", "User deleted.");
  redirect("/admin/users");
}

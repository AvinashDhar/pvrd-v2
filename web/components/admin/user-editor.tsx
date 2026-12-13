"use client";

import { useActionState } from "react";
import { ActionForm, FormBanner, FormField } from "@/components/action-form";
import { ImageFileInput } from "@/components/admin/image-file-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateAdminUser } from "@/lib/actions/users";
import { roleLabel } from "@/lib/auth/access";
import { userTypes, type UserType } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";

export type EditableUser = {
  id: string;
  name: string;
  email: string | null;
  mobile: string;
  whatsapp: string | null;
  userType: UserType;
  state: string | null;
  city: string | null;
  pinCode: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  photoUrl: string | null;
  businessName: string | null;
  gstNumber: string | null;
  visitingCardUrl: string | null;
};

export function UserEditor({ user }: { user: EditableUser }) {
  const [state, action, pending] = useActionState(updateAdminUser, null as FormState);
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <ActionForm action={action} state={state} className="pvrd-card grid gap-5 p-5 sm:p-6">
      <input type="hidden" name="id" value={user.id} />
      <div className="flex items-center gap-4">
        {user.photoUrl ? (
          <img src={user.photoUrl} alt="" className="size-20 rounded-full border border-border object-cover" />
        ) : (
          <div className="flex size-20 items-center justify-center rounded-full bg-muted font-heading text-2xl font-semibold text-primary">
            {initial}
          </div>
        )}
        <div>
          <h2 className="font-heading text-lg font-semibold">Profile</h2>
          <p className="text-sm text-muted-foreground">Changes apply the next time this person uses the app.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" name="name" state={state} required>
          <Input name="name" defaultValue={user.name} required minLength={2} maxLength={160} />
        </FormField>
        <FormField label="Mobile" name="mobile" state={state} required tooltip="Used to sign in. Enter a 10-digit Indian mobile number.">
          <Input name="mobile" defaultValue={user.mobile} required inputMode="tel" autoComplete="tel" />
        </FormField>
        <FormField label="Email" name="email" state={state} hint="Leave blank if they have no email.">
          <Input name="email" type="email" defaultValue={user.email ?? ""} maxLength={255} autoComplete="email" />
        </FormField>
        <FormField label="WhatsApp number" name="whatsapp" state={state}>
          <Input name="whatsapp" defaultValue={user.whatsapp ?? ""} maxLength={32} inputMode="tel" />
        </FormField>
        <FormField label="Business name" name="businessName" state={state} tooltip="Required for retailer accounts. Shown when you approve the signup.">
          <Input name="businessName" defaultValue={user.businessName ?? ""} maxLength={160} autoComplete="organization" />
        </FormField>
        <FormField label="GST number" name="gstNumber" state={state} hint="Optional. A 15-character GSTIN, or blank if they have none.">
          <Input name="gstNumber" defaultValue={user.gstNumber ?? ""} maxLength={15} autoComplete="off" />
        </FormField>
        <FormField label="Account type" name="userType" state={state} required tooltip="This chooses trade or consumer pricing and loyalty rules.">
          <select name="userType" defaultValue={user.userType} required className="pvrd-select">
            {userTypes.map((type) => (
              <option key={type} value={type}>
                {roleLabel(type)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="City" name="city" state={state} required>
          <Input name="city" defaultValue={user.city ?? ""} required minLength={2} maxLength={120} />
        </FormField>
        <FormField label="State" name="state" state={state}>
          <Input name="state" defaultValue={user.state ?? ""} maxLength={120} />
        </FormField>
        <FormField label="PIN code" name="pinCode" state={state}>
          <Input name="pinCode" defaultValue={user.pinCode ?? ""} maxLength={12} inputMode="numeric" />
        </FormField>
        <FormField label="Address line 1" name="addressLine1" state={state} className="sm:col-span-2">
          <Input name="addressLine1" defaultValue={user.addressLine1 ?? ""} maxLength={255} />
        </FormField>
        <FormField label="Address line 2" name="addressLine2" state={state} className="sm:col-span-2">
          <Input name="addressLine2" defaultValue={user.addressLine2 ?? ""} maxLength={255} />
        </FormField>
      </div>

      {user.visitingCardUrl ? (
        <a href={user.visitingCardUrl} target="_blank" rel="noreferrer" className="block w-fit">
          <img src={user.visitingCardUrl} alt="Visiting card" className="h-36 w-auto rounded-lg border border-border object-contain" />
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">No visiting card uploaded.</p>
      )}
      <FormField label="Replace visiting card" name="visitingCard" state={state} hint="JPG, PNG, or WEBP, up to 5 MB. Leave empty to keep the current card.">
        <ImageFileInput name="visitingCard" invalid={state?.field === "visitingCard"} />
      </FormField>
      <FormField label="Replace photo" name="photo" state={state} hint="JPG, PNG, or WEBP, up to 5 MB. Leave empty to keep the current photo.">
        <ImageFileInput name="photo" invalid={state?.field === "photo"} />
      </FormField>

      <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h3 className="font-heading text-base font-semibold">Password</h3>
          <p className="mt-1 text-sm text-muted-foreground">Leave both fields blank to keep the current password. A new password signs them out of the app.</p>
        </div>
        <FormField label="New password" name="password" state={state}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} />
        </FormField>
        <FormField label="Confirm new password" name="confirm" state={state}>
          <Input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} />
        </FormField>
      </div>

      <FormBanner state={state} />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Save account"}
      </Button>
    </ActionForm>
  );
}

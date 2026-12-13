"use client";

import { useActionState } from "react";
import { ImageFileInput } from "@/components/admin/image-file-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createAdminCatalogueUser, type CreateUserState } from "@/lib/actions/users";

export function CreateUserForm() {
  const [state, action, pending] = useActionState(createAdminCatalogueUser, null as CreateUserState);

  return (
    <form action={action} className="pvrd-card space-y-3 p-4 sm:p-5">
      <h2 className="font-heading text-base font-semibold">Create Carpenter / Retailer / Consumer</h2>
      <p className="text-sm text-muted-foreground">
        Admin-created accounts activate immediately and record your Admin ID for audit. Mobile must be unique.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Name</span>
          <Input name="name" required minLength={2} maxLength={160} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Mobile</span>
          <Input name="mobile" required placeholder="10-digit mobile" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Email (optional)</span>
          <Input name="email" type="email" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">City</span>
          <Input name="city" required minLength={2} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Account type</span>
          <select name="userType" className="pvrd-select" defaultValue="retailer" required>
            <option value="retailer">Retailer</option>
            <option value="contractor">Carpenter / Contractor</option>
            <option value="consumer">Consumer</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Temporary password</span>
          <Input name="password" type="password" required minLength={8} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Business name</span>
          <Input name="businessName" maxLength={160} placeholder="Required for retailers" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">GST number</span>
          <Input name="gstNumber" maxLength={15} placeholder="Optional" />
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">
          <span className="font-medium">Visiting card</span>
          <ImageFileInput name="visitingCard" />
          <span className="text-xs text-muted-foreground">Optional here. Self-signup retailers must upload one.</span>
        </label>
      </div>
      {state?.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state?.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create account"}
      </Button>
    </form>
  );
}

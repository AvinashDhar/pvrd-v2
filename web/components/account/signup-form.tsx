"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ActionForm, FieldIssue, FormBanner, invalidProps } from "@/components/action-form";
import { ImageFileInput } from "@/components/admin/image-file-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/phone-input";
import { PvrdLogo } from "@/components/admin/logo";
import { AccountBenefits } from "@/components/catalogue/account-benefits";
import { catalogueRoles } from "@/lib/auth/access";
import { signup } from "@/lib/actions/account";

export function SignupForm({ returnTo }: { returnTo?: string | null }) {
  const [state, action, pending] = useActionState(signup, null);
  const [userType, setUserType] = useState("retailer");
  const retailer = userType === "retailer";

  return (
    <div className="safe-screen flex min-h-dvh items-center justify-center bg-background">
      <ActionForm className="pvrd-card w-full max-w-lg space-y-4 p-5 sm:p-7" action={action} state={state}>
        <PvrdLogo inverted />
        {returnTo ? <input type="hidden" name="next" value={returnTo} /> : null}
        <AccountBenefits title="Create an account for these benefits" />
        <div>
          <h1 className="font-heading text-2xl font-semibold">Create an account</h1>
          <p className="text-sm text-muted-foreground">
            Retailer, carpenter, and contractor accounts wait for approval. Consumers can sign in immediately. Signed-in accounts can add products to the cart, request a quotation, and discuss it with OM PVRD.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={160} {...invalidProps(state, "name")} />
          <FieldIssue state={state} name="name" />
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="mobile">Mobile</Label>
            <PhoneInput id="mobile" name="mobile" mode="mobile" placeholder="10-digit mobile" required {...invalidProps(state, "mobile")} />
            <FieldIssue state={state} name="mobile" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" maxLength={255} {...invalidProps(state, "email")} />
            <FieldIssue state={state} name="email" />
          </div>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" name="city" autoComplete="address-level2" required minLength={2} maxLength={120} {...invalidProps(state, "city")} />
            <FieldIssue state={state} name="city" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="userType">Account type</Label>
            <select
              id="userType"
              name="userType"
              required
              value={userType}
              onChange={(event) => setUserType(event.target.value)}
              className="pvrd-select bg-transparent"
              {...invalidProps(state, "userType")}
            >
              {catalogueRoles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
            <FieldIssue state={state} name="userType" />
          </div>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="referralCode">Referral code (optional)</Label>
            <Input id="referralCode" name="referralCode" maxLength={16} autoComplete="off" {...invalidProps(state, "referralCode")} />
            <FieldIssue state={state} name="referralCode" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="carpenterCode">Carpenter code (optional)</Label>
            <Input id="carpenterCode" name="carpenterCode" maxLength={8} autoComplete="off" placeholder="e.g. RITE3210" {...invalidProps(state, "carpenterCode")} />
            <FieldIssue state={state} name="carpenterCode" />
          </div>
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              {...invalidProps(state, "password")}
            />
            <FieldIssue state={state} name="password" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="confirm">Confirm password</Label>
            <Input
              id="confirm"
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              {...invalidProps(state, "confirm")}
            />
            <FieldIssue state={state} name="confirm" />
          </div>
        </div>
        {retailer ? (
          <div className="grid gap-4 rounded-xl border border-border bg-muted/40 p-4">
            <div>
              <p className="text-sm font-medium">Retailer details</p>
              <p className="text-xs text-muted-foreground">OM PVRD reviews the business name, GST number, and visiting card before approving the account.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="businessName">Business name</Label>
              <Input id="businessName" name="businessName" required minLength={2} maxLength={160} autoComplete="organization" {...invalidProps(state, "businessName")} />
              <FieldIssue state={state} name="businessName" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="gstNumber">GST number</Label>
              <Input id="gstNumber" name="gstNumber" maxLength={15} autoComplete="off" placeholder="If available" {...invalidProps(state, "gstNumber")} />
              <FieldIssue state={state} name="gstNumber" />
              <p className="text-xs text-muted-foreground">Optional. Leave blank if the business has no GST number.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="visitingCard">Visiting card</Label>
              <ImageFileInput id="visitingCard" name="visitingCard" required describedBy="card-hint" invalid={state?.field === "visitingCard"} />
              <FieldIssue state={state} name="visitingCard" />
              <p id="card-hint" className="text-xs text-muted-foreground">Required. JPG, PNG, or WEBP, up to 5 MB.</p>
            </div>
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="photo">Profile photo</Label>
          <ImageFileInput id="photo" name="photo" describedBy="photo-hint" invalid={state?.field === "photo"} />
          <FieldIssue state={state} name="photo" />
          <p id="photo-hint" className="text-xs text-muted-foreground">Optional. JPG, PNG, or WEBP, up to 5 MB.</p>
        </div>
        <FormBanner state={state} />
        <Button type="submit" className="w-full" size="lg" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already registered?{" "}
          <Link href={returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login"} className="font-medium text-primary">
            Sign in
          </Link>
        </p>
      </ActionForm>
    </div>
  );
}

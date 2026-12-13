"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function GuestOffer({ next }: { next?: string }) {
  const href = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return (
    <Link href={href} className="pvrd-card block p-4 text-sm leading-relaxed font-medium text-primary">
      Sign in to add products to your cart, request a quotation, and discuss it with OM PVRD.
    </Link>
  );
}

export const accountBenefits = [
  {
    title: "Request a quotation",
    detail: "Add the sizes and quantities you need to your cart and send the list to OM PVRD.",
  },
  {
    title: "Quotation pricing in cart",
    detail: "Applicable rates for your account appear in the cart when you request a quotation.",
  },
  {
    title: "Discuss with OM PVRD",
    detail: "After you sign in, reply on an open quotation until you or OM PVRD closes it.",
  },
] as const;

export function AccountBenefits({
  showActions = false,
  next,
  title = "Sign in to request quotations and message OM PVRD",
}: {
  showActions?: boolean;
  next?: string;
  title?: string;
}) {
  const login = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  const signup = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";
  return (
    <section className="pvrd-card p-5 sm:p-6">
      <p className="pvrd-kicker">Why sign in</p>
      <h2 className="mt-2 font-heading text-xl font-semibold text-primary sm:text-2xl">{title}</h2>
      <ul className="mt-4 grid gap-3">
        {accountBenefits.map((item) => (
          <li key={item.title}>
            <p className="font-medium text-primary">{item.title}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
          </li>
        ))}
      </ul>
      {showActions ? (
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button render={<Link href={login} />} size="lg" className="h-12 sm:w-auto">
            Sign in
          </Button>
          <Button render={<Link href={signup} />} variant="outline" size="lg" className="h-12 sm:w-auto">
            Create account
          </Button>
        </div>
      ) : null}
    </section>
  );
}

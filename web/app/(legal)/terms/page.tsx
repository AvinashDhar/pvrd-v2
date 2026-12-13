import { SiteShell } from "@/components/catalogue/site-shell";

export default function TermsPage() {
  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-10 pb-28 md:pb-10">
        <h1 className="font-heading text-3xl font-semibold text-primary">Terms &amp; Conditions</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Catalogue prices, stock, and offers may change without notice. Trade prices apply only to approved
          retailer/contractor accounts. Loyalty points follow the published eligibility, redemption, and expiry
          rules. Orders booked by OM PVRD staff on your behalf remain subject to confirmation.
        </p>
      </main>
    </SiteShell>
  );
}

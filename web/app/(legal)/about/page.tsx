import { SiteShell } from "@/components/catalogue/site-shell";

export default function AboutPage() {
  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-10 pb-28 md:pb-10">
        <h1 className="font-heading text-3xl font-semibold text-primary">About Us</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Om Plywood Emporium (OM PVRD) supplies premium hardware fittings for retailers, carpenters,
          contractors, and homeowners. Browse the catalogue, request quotations, and track loyalty rewards
          from one shared product catalogue.
        </p>
      </main>
    </SiteShell>
  );
}

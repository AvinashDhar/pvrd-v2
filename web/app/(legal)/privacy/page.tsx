import { SiteShell } from "@/components/catalogue/site-shell";

export default function PrivacyPage() {
  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-10 pb-28 md:pb-10">
        <h1 className="font-heading text-3xl font-semibold text-primary">Privacy Policy</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          We collect account details such as name, mobile number, and optional email/address to provide
          catalogue access, quotations, orders, and loyalty benefits. Data is used only for OM PVRD business
          operations and is not sold to third parties.
        </p>
      </main>
    </SiteShell>
  );
}

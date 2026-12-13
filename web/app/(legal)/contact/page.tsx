import { SiteShell } from "@/components/catalogue/site-shell";

export default function ContactPage() {
  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-10 pb-28 md:pb-10">
        <h1 className="font-heading text-3xl font-semibold text-primary">Contact Us</h1>
        <div className="mt-4 space-y-2 text-base leading-relaxed text-muted-foreground">
          <p>Om Plywood Emporium</p>
          <p>K D N SINGH GALI, Bye Pass Rd, Chas, Bokaro Steel City, Jharkhand 827013</p>
          <p>
            Phone:{" "}
            <a className="font-semibold text-primary" href="tel:+917940001200">
              +91 79 4000 1200
            </a>
          </p>
        </div>
      </main>
    </SiteShell>
  );
}

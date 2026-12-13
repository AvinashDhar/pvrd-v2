import Link from "next/link";
import { SiteShell } from "@/components/catalogue/site-shell";
import { getUserSession } from "@/lib/auth/session";
import { listInbox } from "@/lib/notifications/inbox";
import { listOfferRows, offerIsCurrent } from "@/lib/records";
import { formatDate } from "@/lib/format";

export default async function NewsFeedPage() {
  const account = await getUserSession();
  const [notifications, offers] = await Promise.all([
    account ? listInbox(account) : Promise.resolve([]),
    listOfferRows(),
  ]);
  const liveOffers = offers.filter(offerIsCurrent);

  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-8 pb-28 md:pb-8">
        <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">Updates</p>
        <h1 className="mt-1 font-heading text-3xl font-semibold text-primary">News Feed</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          New products, offers, and business announcements from OM PVRD.
        </p>

        <section className="mt-8 grid gap-3">
          <h2 className="font-heading text-lg font-semibold text-primary">Offers</h2>
          {liveOffers.length === 0 ? (
            <p className="rounded-2xl bg-muted/60 px-4 py-5 text-sm text-muted-foreground">No live offers right now.</p>
          ) : (
            liveOffers.map((offer) => (
              <Link
                key={offer.id}
                href="/products"
                className="rounded-2xl border border-[#003c6c]/8 bg-white px-4 py-4 transition-colors hover:bg-muted/40"
              >
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{offer.type}</p>
                <p className="mt-1 text-base font-semibold text-primary">{offer.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{offer.scope}</p>
              </Link>
            ))
          )}
        </section>

        <section className="mt-8 grid gap-3">
          <h2 className="font-heading text-lg font-semibold text-primary">Notifications</h2>
          {!account ? (
            <p className="rounded-2xl bg-muted/60 px-4 py-5 text-sm text-muted-foreground">
              <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">
                Sign in
              </Link>{" "}
              to see personalised notifications.
            </p>
          ) : notifications.length === 0 ? (
            <p className="rounded-2xl bg-muted/60 px-4 py-5 text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            notifications.slice(0, 30).map((item) => (
              <article key={item.id} className="rounded-2xl border border-[#003c6c]/8 bg-white px-4 py-4">
                <p className="text-base font-semibold text-primary">{item.title}</p>
                {item.message ? <p className="mt-1 text-sm text-muted-foreground">{item.message}</p> : null}
                <p className="mt-2 text-xs text-muted-foreground">{formatDate(item.createdAt)}</p>
              </article>
            ))
          )}
        </section>
      </main>
    </SiteShell>
  );
}

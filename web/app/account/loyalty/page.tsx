import Link from "next/link";
import { redirect } from "next/navigation";
import { eq, desc } from "drizzle-orm";
import { getUserSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loyaltyTransactions, loyaltyWallets, users } from "@/lib/db/schema";
import { SiteShell } from "@/components/catalogue/site-shell";
import { maxRedeemable, PROTECTED_POINTS } from "@/lib/loyalty/rules";

export default async function AccountLoyaltyPage() {
  const account = await getUserSession();
  if (!account) redirect("/login?returnTo=/account/loyalty");

  const [[wallet], [user], txs] = await Promise.all([
    db.select().from(loyaltyWallets).where(eq(loyaltyWallets.userId, account.id)).limit(1),
    db
      .select({ referralCode: users.referralCode, carpenterCode: users.carpenterCode })
      .from(users)
      .where(eq(users.id, account.id))
      .limit(1),
    db
      .select()
      .from(loyaltyTransactions)
      .where(eq(loyaltyTransactions.userId, account.id))
      .orderBy(desc(loyaltyTransactions.createdAt))
      .limit(40),
  ]);

  const available = wallet?.available ?? 0;
  const redeemable = maxRedeemable(available);

  return (
    <SiteShell>
      <main className="pvrd-page space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href="/account" className="hover:underline">
              Account
            </Link>
            <span className="mx-2">/</span>
            Loyalty
          </p>
          <h1 className="font-heading text-2xl font-semibold text-primary">My Loyalty Points</h1>
        </div>

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="pvrd-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Available</p>
            <p className="mt-1 font-heading text-2xl font-semibold">{available}</p>
          </div>
          <div className="pvrd-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Redeemable</p>
            <p className="mt-1 font-heading text-2xl font-semibold">{redeemable}</p>
            <p className="mt-1 text-xs text-muted-foreground">First {PROTECTED_POINTS.toLocaleString()} points are protected.</p>
          </div>
          <div className="pvrd-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Redeemed / Expired</p>
            <p className="mt-1 font-heading text-2xl font-semibold">
              {wallet?.redeemed ?? 0} / {wallet?.expired ?? 0}
            </p>
          </div>
        </section>

        <section className="pvrd-card space-y-2 p-4 sm:p-5">
          <h2 className="font-heading text-base font-semibold">Your codes</h2>
          <p className="text-sm">
            Referral code: <span className="font-semibold">{user?.referralCode || "—"}</span>
          </p>
          {user?.carpenterCode ? (
            <p className="text-sm">
              Carpenter code: <span className="font-semibold">{user.carpenterCode}</span>
            </p>
          ) : null}
        </section>

        <section className="pvrd-card overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-heading text-base font-semibold">Transaction history</h2>
          </div>
          {txs.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No loyalty activity yet.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {txs.map((tx) => (
                <li key={tx.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium capitalize">{tx.type}</p>
                    <p className="text-xs text-muted-foreground">{tx.note || tx.sourceType || ""}</p>
                  </div>
                  <span className={tx.points >= 0 ? "text-emerald-700" : "text-destructive"}>
                    {tx.points >= 0 ? "+" : ""}
                    {tx.points}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </SiteShell>
  );
}

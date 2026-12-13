import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { SiteShell } from "@/components/catalogue/site-shell";
import { getUserSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { salesOrders } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";

export default async function AccountOrdersPage() {
  const account = await getUserSession();
  if (!account) redirect("/login?next=/account/orders");

  const rows = await db
    .select()
    .from(salesOrders)
    .where(eq(salesOrders.customerId, account.id))
    .orderBy(desc(salesOrders.createdAt))
    .limit(50);

  return (
    <SiteShell>
      <main className="safe-gutter mx-auto max-w-3xl py-8 pb-28 md:pb-8">
        <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">Account</p>
        <h1 className="mt-1 font-heading text-3xl font-semibold text-primary">My Orders</h1>
        <p className="mt-2 text-sm text-muted-foreground">Orders booked for your account by OM PVRD.</p>

        <div className="mt-6 grid gap-3">
          {rows.length === 0 ? (
            <p className="rounded-2xl bg-muted/60 px-4 py-5 text-sm text-muted-foreground">
              No orders yet.{" "}
              <Link href="/products" className="font-semibold text-primary underline-offset-2 hover:underline">
                Browse products
              </Link>
            </p>
          ) : (
            rows.map((order) => (
              <article key={order.id} className="rounded-2xl border border-[#003c6c]/8 bg-white px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold text-primary">{order.reference}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                  </div>
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {order.isEdited ? "Edited" : order.status}
                  </p>
                </div>
              </article>
            ))
          )}
        </div>
      </main>
    </SiteShell>
  );
}

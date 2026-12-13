import Link from "next/link";
import { notFound } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { UserEditor } from "@/components/admin/user-editor";
import { UserAccess } from "@/components/admin/user-controls";
import { StatusBadge } from "@/components/admin/status-badge";
import { db } from "@/lib/db";
import { admins, loyaltyWallets, quotations, users } from "@/lib/db/schema";
import { roleLabel } from "@/lib/auth/access";
import { formatDate, formatDateTime } from "@/lib/format";

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) notFound();

  const [creator, referrer, wallet, quotationCount] = await Promise.all([
    user.createdByAdminId
      ? db.select({ name: admins.name }).from(admins).where(eq(admins.id, user.createdByAdminId)).limit(1).then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    user.referredByUserId
      ? db
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(eq(users.id, user.referredByUserId))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
    db
      .select({ available: loyaltyWallets.available, redeemed: loyaltyWallets.redeemed, expired: loyaltyWallets.expired })
      .from(loyaltyWallets)
      .where(eq(loyaltyWallets.userId, user.id))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({ total: count() })
      .from(quotations)
      .where(eq(quotations.userId, user.id))
      .then((rows) => Number(rows[0]?.total ?? 0)),
  ]);

  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  const address = [user.addressLine1, user.addressLine2, user.city, user.state, user.pinCode].filter(Boolean).join(", ");

  return (
    <div className="space-y-4">
      <Link href="/admin/users" className="text-sm font-medium text-primary">
        All users
      </Link>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <UserEditor
          user={{
            id: user.id,
            name: user.name,
            email: user.email,
            mobile: user.mobile,
            whatsapp: user.whatsapp,
            userType: user.userType,
            state: user.state,
            city: user.city,
            pinCode: user.pinCode,
            addressLine1: user.addressLine1,
            addressLine2: user.addressLine2,
            photoUrl: user.photoUrl,
            businessName: user.businessName,
            gstNumber: user.gstNumber,
            visitingCardUrl: user.visitingCardUrl,
          }}
        />

        <div className="grid gap-4">
          <section className="pvrd-card grid gap-3 p-5">
            <div className="flex items-center gap-3">
              {user.photoUrl ? (
                <img src={user.photoUrl} alt="" className="size-14 rounded-full border border-border object-cover" />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-full bg-muted font-heading text-xl font-semibold text-primary">
                  {initial}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-heading text-lg font-semibold">{user.name}</p>
                <p className="text-sm text-muted-foreground">{roleLabel(user.userType)}</p>
              </div>
            </div>
            <StatusBadge value={user.status} />
            <dl className="grid gap-2 text-sm">
              <Fact label="Mobile" value={user.mobile} />
              <Fact label="Email" value={user.email || "No email"} />
              <Fact label="WhatsApp" value={user.whatsapp || "Not set"} />
              <Fact label="Address" value={address || "Not set"} />
              <Fact label="Carpenter code" value={user.carpenterCode || "Not issued"} />
              <Fact label="Referral code" value={user.referralCode || "Not issued"} />
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">Referred by</dt>
                <dd>
                  {referrer ? (
                    <Link href={`/admin/users/${referrer.id}`} className="font-medium text-primary">
                      {referrer.name}
                    </Link>
                  ) : (
                    "Nobody"
                  )}
                </dd>
              </div>
              <Fact label="Created by" value={creator ? creator.name : "Self sign-up"} />
              <Fact label="Registered" value={formatDate(user.createdAt)} />
              <Fact label="Last sign-in" value={user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Never"} />
              <Fact label="Quotations" value={String(quotationCount)} />
              <Fact
                label="Loyalty points"
                value={wallet ? `${wallet.available} available · ${wallet.redeemed} redeemed · ${wallet.expired} expired` : "No wallet yet"}
              />
            </dl>
          </section>

          {user.userType === "retailer" || user.businessName || user.gstNumber || user.visitingCardUrl ? (
            <section className="pvrd-card grid gap-3 p-5">
              <h2 className="font-heading text-base font-semibold">Retailer verification</h2>
              <p className="text-sm text-muted-foreground">Check these details before you approve the account.</p>
              <dl className="grid gap-2 text-sm">
                <Fact label="Business name" value={user.businessName || "Not provided"} />
                <Fact label="GST number" value={user.gstNumber || "Not provided"} />
              </dl>
              {user.visitingCardUrl ? (
                <a href={user.visitingCardUrl} target="_blank" rel="noreferrer" className="block">
                  <img src={user.visitingCardUrl} alt="Visiting card" className="max-h-64 w-full rounded-lg border border-border object-contain" />
                  <span className="mt-1 block text-sm font-medium text-primary">Open visiting card</span>
                </a>
              ) : (
                <p className="text-sm text-destructive">No visiting card uploaded.</p>
              )}
            </section>
          ) : null}

          <section className="pvrd-card grid gap-3 p-5">
            <h2 className="font-heading text-base font-semibold">Account access</h2>
            <UserAccess id={user.id} status={user.status} blockReason={user.blockReason} />
          </section>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}

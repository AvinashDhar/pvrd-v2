import { and, count, eq, like, or, sql, type SQL } from "drizzle-orm";
import { Users } from "lucide-react";
import Link from "next/link";
import { StatCard } from "@/components/admin/stat-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { CreateUserForm } from "@/components/admin/create-user-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { accountStatuses, users, userTypes } from "@/lib/db/schema";
import { roleLabel } from "@/lib/auth/access";
import { formatDate } from "@/lib/format";

function asNumber(value: unknown) {
  return Number(value ?? 0);
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; status?: string }>;
}) {
  const filters = await searchParams;
  const q = filters.q?.trim() ?? "";
  const type = userTypes.find((item) => item === filters.type);
  const status = accountStatuses.find((item) => item === filters.status);
  const where: SQL[] = [];
  if (q) {
    const term = `%${q.replace(/[%_]/g, "")}%`;
    where.push(or(like(users.name, term), like(users.mobile, term), like(users.email, term), like(users.city, term))!);
  }
  if (type) where.push(eq(users.userType, type));
  if (status) where.push(eq(users.status, status));

  const [totals] = await db
    .select({
      total: count(),
      retailers: sql<number>`sum(case when ${users.userType} = 'retailer' then 1 else 0 end)`,
      contractors: sql<number>`sum(case when ${users.userType} = 'contractor' then 1 else 0 end)`,
      pending: sql<number>`sum(case when ${users.status} = 'pending' then 1 else 0 end)`,
    })
    .from(users);

  const rows = await db
    .select()
    .from(users)
    .where(where.length ? and(...where) : undefined)
    .orderBy(sql`${users.createdAt} desc`);

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={asNumber(totals?.total)} icon={Users} tone="blue" />
        <StatCard label="Retailers" value={asNumber(totals?.retailers)} icon={Users} tone="green" />
        <StatCard label="Contractors" value={asNumber(totals?.contractors)} icon={Users} tone="orange" />
        <StatCard label="Waiting for approval" value={asNumber(totals?.pending)} icon={Users} tone="purple" />
      </section>

      <CreateUserForm />

      <form className="flex min-w-0 flex-wrap items-center gap-2" action="/admin/users">
        <Input name="q" aria-label="Search users" defaultValue={q} placeholder="Search name, mobile, email, or city" className="w-full min-w-0 sm:w-72" />
        <select name="type" aria-label="Account type" defaultValue={type ?? ""} className="pvrd-select sm:w-auto sm:shrink-0">
          <option value="">All types</option>
          {userTypes.map((item) => (
            <option key={item} value={item}>
              {roleLabel(item)}
            </option>
          ))}
        </select>
        <select name="status" aria-label="Account status" defaultValue={status ?? ""} className="pvrd-select sm:w-auto sm:shrink-0">
          <option value="">All statuses</option>
          {accountStatuses.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <div className="pvrd-card overflow-x-auto">
        <table className="w-full min-w-[880px] text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr>
              {["User", "Type", "Contact", "Place", "Registered", "Status", ""].map((col) => (
                <th key={col || "actions"} className="px-4 py-3 font-medium">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No accounts match this filter.
                </td>
              </tr>
            ) : (
              rows.map((user) => {
                const place = [user.city, user.state].filter(Boolean).join(", ") || "—";
                const initial = user.name.trim().charAt(0).toUpperCase() || "?";
                return (
                  <tr key={user.id} className="pvrd-row">
                    <td className="px-4 py-3">
                      <Link href={`/admin/users/${user.id}`} className="flex items-center gap-3">
                        {user.photoUrl ? (
                          <img src={user.photoUrl} alt="" className="size-10 rounded-full border border-border object-cover" />
                        ) : (
                          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-sm font-semibold text-primary">
                            {initial}
                          </span>
                        )}
                        <span>
                          <span className="block font-medium">{user.name}</span>
                          {user.businessName ? <span className="block text-xs text-muted-foreground">{user.businessName}</span> : null}
                          <span className="block text-xs text-muted-foreground">{user.email || "No email"}</span>
                          {user.blockReason ? <span className="block text-xs text-destructive">Blocked: {user.blockReason}</span> : null}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">{roleLabel(user.userType)}</td>
                    <td className="px-4 py-3">
                      <p>{user.mobile}</p>
                      {user.whatsapp ? <p className="text-xs text-muted-foreground">WhatsApp {user.whatsapp}</p> : null}
                    </td>
                    <td className="px-4 py-3">{place}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(user.createdAt)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={user.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Button render={<Link href={`/admin/users/${user.id}`} />} variant="outline" size="sm">
                        Manage
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

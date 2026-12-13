import Link from "next/link";
import { listSalesOrders } from "@/lib/orders/sales-orders";
import { DeleteOrderButton } from "@/components/admin/delete-order-button";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim() ?? "";
  const orders = await listSalesOrders({ limit: 100, q });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {orders.length} {orders.length === 1 ? "order" : "orders"} in the sales book. Edits keep the original and overwrite version 2.
        </p>
        <Button render={<Link href="/admin/orders/new" />}>New order</Button>
      </div>
      <form className="flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search reference, customer, or mobile" className="w-full sm:max-w-sm" />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {q ? (
          <Button variant="ghost" render={<Link href="/admin/orders" />}>
            Clear
          </Button>
        ) : null}
      </form>
      <div className="pvrd-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Mobile</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created by</th>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {q ? `No orders match “${q}”.` : "No booked orders yet."}
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/orders/${order.id}`} className="font-medium hover:underline">
                      {order.reference}
                    </Link>
                    {order.isEdited ? (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        EDITED
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{order.customerName}</td>
                  <td className="px-4 py-3">{order.customerMobile}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={order.status} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{order.createdByName}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(order.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <DeleteOrderButton orderId={order.id} reference={order.reference} customerName={order.customerName} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

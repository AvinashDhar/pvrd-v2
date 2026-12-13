import Link from "next/link";
import { listSalesOrders } from "@/lib/orders/sales-orders";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";

export default async function AdminOrdersPage() {
  const orders = await listSalesOrders(100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Admin/salesperson orders. Original version stays immutable; edits overwrite Version 2 only and mark the order EDITED.
        </p>
        <Button render={<Link href="/admin/orders/new" />}>New order</Button>
      </div>
      <div className="pvrd-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Mobile</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created by</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No booked orders yet.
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
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

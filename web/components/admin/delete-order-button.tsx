"use client";

import { NotifyForm } from "@/components/admin/notify-form";
import { Button } from "@/components/ui/button";
import { deleteSalesOrderAction } from "@/lib/actions/sales-orders";

export function DeleteOrderButton({
  orderId,
  reference,
  customerName,
}: {
  orderId: string;
  reference: string;
  customerName: string;
}) {
  return (
    <NotifyForm
      action={deleteSalesOrderAction}
      confirm={`Delete ${reference} for ${customerName}? It leaves the sales book and cannot be undone.`}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="destructive" size="sm">
        Delete
      </Button>
    </NotifyForm>
  );
}

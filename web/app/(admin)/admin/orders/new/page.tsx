import Link from "next/link";
import { OrderBookingForm } from "@/components/admin/order-booking-form";

export default function NewSalesOrderPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-semibold">Book order</h1>
          <p className="text-sm text-muted-foreground">
            Create an order on behalf of a customer. Fetch by mobile or enter name + mobile to create a basic record.
          </p>
        </div>
        <Link href="/admin/orders" className="text-sm font-medium text-primary hover:underline">
          Back to orders
        </Link>
      </div>
      <OrderBookingForm mode="create" />
    </div>
  );
}

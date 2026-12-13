import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteOrderButton } from "@/components/admin/delete-order-button";
import { OrderBookingForm } from "@/components/admin/order-booking-form";
import { OrderSummaryPanel } from "@/components/admin/order-summary-panel";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatOrderWhatsAppSummary, getSalesOrder } from "@/lib/orders/sales-orders";
import type { SalesOrderSnapshot, SalesOrderSnapshotLine } from "@/lib/db/schema";

function linesFromVersion(
  order: NonNullable<Awaited<ReturnType<typeof getSalesOrder>>>,
  versionNumber: number,
): SalesOrderSnapshotLine[] {
  const version = order.versions.find((item) => item.versionNumber === versionNumber);
  const snap = version?.snapshot as SalesOrderSnapshot | undefined;
  if (snap?.lines?.length) return snap.lines;
  return order.items
    .filter((item) => item.versionNumber === versionNumber)
    .map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      isManual: item.isManual,
      particular: item.particular,
      quantity: String(item.quantity),
      unit: item.unit,
      quotedRate: item.quotedRate,
    }));
}

export default async function SalesOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const order = await getSalesOrder(id);
  if (!order) notFound();

  const editing = edit === "1";
  const latestVersion = order.isEdited ? 2 : 1;
  const v1Lines = linesFromVersion(order, 1);
  const v2Lines = order.isEdited ? linesFromVersion(order, 2) : [];
  const latestLines = latestVersion === 2 ? v2Lines : v1Lines;
  const summary = formatOrderWhatsAppSummary(order);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href="/admin/orders" className="hover:underline">
              Orders
            </Link>
            <span className="mx-2">/</span>
            {order.reference}
            {order.isEdited ? (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                EDITED
              </span>
            ) : null}
          </p>
          <h1 className="font-heading text-xl font-semibold">{order.customerName}</h1>
          <p className="text-sm text-muted-foreground">
            {order.customerMobile}
            {order.customerAddress ? ` · ${order.customerAddress}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge value={order.status} />
          <DeleteOrderButton orderId={order.id} reference={order.reference} customerName={order.customerName} />
          {!editing ? (
            <Link
              href={`/admin/orders/${order.id}?edit=1`}
              className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Edit (Version 2)
            </Link>
          ) : (
            <Link
              href={`/admin/orders/${order.id}`}
              className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              Cancel edit
            </Link>
          )}
        </div>
      </div>

      {editing ? (
        <OrderBookingForm
          mode="edit"
          orderId={order.id}
          initial={{
            customerName: order.customerName,
            customerMobile: order.customerMobile,
            customerAddress: order.customerAddress ?? "",
            remarks: order.remarks ?? "",
            lines: latestLines,
          }}
        />
      ) : (
        <>
          <OrderSummaryPanel summary={summary} customerMobile={order.customerMobile} />

          <section className="grid gap-4 lg:grid-cols-2">
            <VersionCard title="Version 1 — Original (immutable)" lines={v1Lines} remarks={order.versions.find((v) => v.versionNumber === 1)?.remarks} />
            {order.isEdited ? (
              <VersionCard
                title="Version 2 — Latest edited"
                lines={v2Lines}
                remarks={order.versions.find((v) => v.versionNumber === 2)?.remarks}
              />
            ) : (
              <div className="pvrd-card p-4 text-sm text-muted-foreground sm:p-5">
                No edits yet. Version 2 appears after the first edit.
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function VersionCard({
  title,
  lines,
  remarks,
}: {
  title: string;
  lines: SalesOrderSnapshotLine[];
  remarks?: string | null;
}) {
  return (
    <div className="pvrd-card space-y-3 p-4 sm:p-5">
      <h2 className="font-heading text-base font-semibold">{title}</h2>
      <ul className="space-y-2 text-sm">
        {lines.map((line, index) => (
          <li key={`${line.particular}-${index}`} className="flex justify-between gap-3 border-b border-border/60 pb-2">
            <span>
              {line.particular}
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {line.quantity} {line.unit}
                {line.isManual ? " · Manual" : ""}
              </span>
            </span>
            <span className="shrink-0 text-muted-foreground">{line.quotedRate ? `₹${line.quotedRate}` : "—"}</span>
          </li>
        ))}
      </ul>
      {remarks ? <p className="text-sm text-muted-foreground">Remarks: {remarks}</p> : null}
    </div>
  );
}

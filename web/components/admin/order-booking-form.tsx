"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { lookupCustomerByMobileAction, saveSalesOrderAction } from "@/lib/actions/sales-orders";
import { salesOrderUnits, type SalesOrderSnapshotLine, type SalesOrderUnit } from "@/lib/orders/units";

type LineDraft = {
  key: string;
  productId: string | null;
  variantId: string | null;
  isManual: boolean;
  particular: string;
  quantity: string;
  unit: SalesOrderUnit;
  quotedRate: string;
};

type SearchHit = {
  id: string;
  variantId?: string | null;
  name: string;
  sku?: string;
  mrp?: number;
  price?: number;
  brand?: string;
};

function newKey() {
  return `line-${Math.random().toString(36).slice(2, 9)}`;
}

function emptyLine(partial?: Partial<LineDraft>): LineDraft {
  return {
    key: newKey(),
    productId: null,
    variantId: null,
    isManual: true,
    particular: "",
    quantity: "1",
    unit: "Pcs",
    quotedRate: "",
    ...partial,
  };
}

export function OrderBookingForm({
  mode,
  orderId,
  initial,
}: {
  mode: "create" | "edit";
  orderId?: string;
  initial?: {
    customerName: string;
    customerMobile: string;
    customerAddress: string;
    remarks: string;
    lines: SalesOrderSnapshotLine[];
  };
}) {
  const [state, action, pending] = useActionState(saveSalesOrderAction, null);
  const [lookupPending, startLookup] = useTransition();
  const [customerName, setCustomerName] = useState(initial?.customerName ?? "");
  const [customerMobile, setCustomerMobile] = useState(initial?.customerMobile ?? "");
  const [customerAddress, setCustomerAddress] = useState(initial?.customerAddress ?? "");
  const [remarks, setRemarks] = useState(initial?.remarks ?? "");
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [lines, setLines] = useState<LineDraft[]>(() =>
    initial?.lines?.length
      ? initial.lines.map((line) =>
          emptyLine({
            productId: line.productId ?? null,
            variantId: line.variantId ?? null,
            isManual: line.isManual,
            particular: line.particular,
            quantity: line.quantity,
            unit: (salesOrderUnits.includes(line.unit as SalesOrderUnit) ? line.unit : "Pcs") as SalesOrderUnit,
            quotedRate: line.quotedRate ?? "",
          }),
        )
      : [emptyLine()],
  );

  const linesJson = useMemo(
    () =>
      JSON.stringify(
        lines.map(({ productId, variantId, isManual, particular, quantity, unit, quotedRate }) => ({
          productId,
          variantId,
          isManual,
          particular,
          quantity,
          unit,
          quotedRate: quotedRate.trim() || null,
        })),
      ),
    [lines],
  );

  function updateLine(key: string, patch: Partial<LineDraft>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function lookupCustomer() {
    startLookup(async () => {
      setLookupNote(null);
      const result = await lookupCustomerByMobileAction(customerMobile);
      if (!result.found) {
        setLookupNote("No registered customer for this mobile. Name will create a basic record on save.");
        return;
      }
      setCustomerName(result.name);
      setCustomerMobile(result.mobile);
      if (result.address) setCustomerAddress(result.address);
      setLookupNote("Customer found — details filled from the account.");
    });
  }

  async function searchProducts(value: string) {
    setQuery(value);
    if (value.trim().length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    try {
      const response = await fetch(`/api/v1/products?q=${encodeURIComponent(value.trim())}&limit=8`, {
        headers: { Accept: "application/json" },
      });
      const body = (await response.json()) as { data?: SearchHit[] };
      setHits(Array.isArray(body.data) ? body.data : []);
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  }

  function addProduct(hit: SearchHit) {
    setLines((current) => [
      ...current.filter((line) => line.particular.trim() || line.productId),
      emptyLine({
        productId: hit.id,
        variantId: hit.variantId ?? null,
        isManual: false,
        particular: hit.brand ? `${hit.brand} · ${hit.name}` : hit.name,
        quotedRate: hit.price != null ? String(hit.price) : hit.mrp != null ? String(hit.mrp) : "",
      }),
    ]);
    setQuery("");
    setHits([]);
  }

  return (
    <form action={action} className="space-y-6">
      {orderId ? <input type="hidden" name="orderId" value={orderId} /> : null}
      <input type="hidden" name="linesJson" value={linesJson} />

      <section className="pvrd-card space-y-4 p-4 sm:p-5">
        <h2 className="font-heading text-base font-semibold">Customer</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Mobile</span>
            <Input
              name="customerMobile"
              value={customerMobile}
              onChange={(event) => setCustomerMobile(event.target.value)}
              placeholder="10-digit mobile"
              required
            />
          </label>
          <div className="flex items-end">
            <Button type="button" variant="outline" disabled={lookupPending || !customerMobile.trim()} onClick={lookupCustomer}>
              {lookupPending ? "Looking…" : "Fetch customer"}
            </Button>
          </div>
        </div>
        {lookupNote ? <p className="text-sm text-muted-foreground">{lookupNote}</p> : null}
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <Input
            name="customerName"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
            required
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Address (optional)</span>
          <Textarea
            name="customerAddress"
            value={customerAddress}
            onChange={(event) => setCustomerAddress(event.target.value)}
            rows={2}
          />
        </label>
      </section>

      <section className="pvrd-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-semibold">Catalogue lines</h2>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((current) => [...current, emptyLine()])}>
            Add manual line
          </Button>
        </div>

        <div className="relative">
          <Input
            value={query}
            onChange={(event) => void searchProducts(event.target.value)}
            placeholder="Search catalogue to add listed products…"
          />
          {searching ? <p className="mt-1 text-xs text-muted-foreground">Searching…</p> : null}
          {hits.length ? (
            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-border bg-background shadow-md">
              {hits.map((hit) => (
                <li key={hit.variantId ? `${hit.id}:${hit.variantId}` : hit.id}>
                  <button
                    type="button"
                    className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => addProduct(hit)}
                  >
                    <span className="font-medium">{hit.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[hit.brand, hit.sku].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-3">
          {lines.map((line, index) => (
            <div key={line.key} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-12">
              <label className="grid gap-1 sm:col-span-5">
                <span className="text-xs font-medium text-muted-foreground">Particular</span>
                <Input
                  value={line.particular}
                  onChange={(event) =>
                    updateLine(line.key, { particular: event.target.value, isManual: line.isManual || !line.productId })
                  }
                  placeholder={line.isManual ? "Unlisted item" : "Product"}
                  required
                />
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">Qty</span>
                <Input
                  value={line.quantity}
                  onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                  inputMode="decimal"
                  required
                />
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">Unit</span>
                <select
                  className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                  value={line.unit}
                  onChange={(event) => updateLine(line.key, { unit: event.target.value as SalesOrderUnit })}
                >
                  {salesOrderUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">Quoted rate</span>
                <Input
                  value={line.quotedRate}
                  onChange={(event) => updateLine(line.key, { quotedRate: event.target.value })}
                  inputMode="decimal"
                  placeholder="Optional"
                />
              </label>
              <div className="flex items-end sm:col-span-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  disabled={lines.length === 1}
                  onClick={() => setLines((current) => current.filter((row) => row.key !== line.key))}
                >
                  Remove
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground sm:col-span-12">
                Line {index + 1}
                {line.isManual ? " · Manual" : " · Catalogue"}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="pvrd-card space-y-3 p-4 sm:p-5">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Remarks (optional)</span>
          <Textarea name="remarks" value={remarks} onChange={(event) => setRemarks(event.target.value)} rows={3} />
        </label>
      </section>

      {state?.error ? <p className="text-sm text-destructive">{state.error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "edit" ? "Save as Version 2" : "Save order"}
        </Button>
      </div>
      {mode === "edit" ? (
        <p className="text-xs text-muted-foreground">
          Version 1 stays immutable. This save creates or overwrites Version 2 only and marks the order EDITED.
        </p>
      ) : null}
    </form>
  );
}

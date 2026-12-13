"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveBulkPrices } from "@/lib/actions/bulk-prices";

type Row = {
  id: string;
  name: string;
  sku: string | null;
  productCode: string | null;
  mrp: string;
  price: string;
  contractorPrice: string | null;
  consumerPrice: string | null;
  brandName: string | null;
  categoryName: string;
};

type Draft = {
  mrp: string;
  price: string;
  contractorPrice: string;
  consumerPrice: string;
};

export function BulkPriceEditor({ products }: { products: Row[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      products.map((product) => [
        product.id,
        {
          mrp: product.mrp,
          price: product.price,
          contractorPrice: product.contractorPrice ?? "",
          consumerPrice: product.consumerPrice ?? "",
        },
      ]),
    ),
  );

  function update(id: string, key: keyof Draft, value: string) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
  }

  function save() {
    startTransition(async () => {
      setError(null);
      setMessage(null);
      const changes: ({ id: string } & Draft)[] = [];
      for (const product of products) {
        const draft = drafts[product.id];
        if (!draft) continue;
        const changed =
          draft.mrp !== product.mrp ||
          draft.price !== product.price ||
          draft.contractorPrice !== (product.contractorPrice ?? "") ||
          draft.consumerPrice !== (product.consumerPrice ?? "");
        if (!changed) continue;
        changes.push({ id: product.id, ...draft });
      }

      const result = await saveBulkPrices(changes);
      if (result.error) {
        setError(result.error);
        return;
      }
      setMessage(result.message ?? "Prices saved.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <div className="flex justify-end">
        <Button type="button" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save All Changes"}
        </Button>
      </div>
      <div className="pvrd-card overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Product</th>
              <th className="px-3 py-2 font-medium">MRP</th>
              <th className="px-3 py-2 font-medium">Trade</th>
              <th className="px-3 py-2 font-medium">Contractor</th>
              <th className="px-3 py-2 font-medium">Consumer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {products.map((product) => {
              const draft = drafts[product.id];
              return (
                <tr key={product.id}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {product.categoryName}
                      {product.brandName ? ` · ${product.brandName}` : ""}
                      {product.sku ? ` · SKU ${product.sku}` : ""}
                      {product.productCode ? ` · Code ${product.productCode}` : ""}
                    </p>
                  </td>
                  {(["mrp", "price", "contractorPrice", "consumerPrice"] as const).map((key) => (
                    <td key={key} className="px-3 py-2">
                      <Input
                        value={draft?.[key] ?? ""}
                        onChange={(event) => update(product.id, key, event.target.value)}
                        inputMode="decimal"
                        className="h-9"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

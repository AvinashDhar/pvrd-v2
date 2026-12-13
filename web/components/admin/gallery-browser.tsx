"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadGalleryAssets } from "@/lib/actions/gallery";
import type { ActionNotice } from "@/lib/forms";
import { cn } from "@/lib/utils";

type Asset = {
  id: string;
  name: string;
  url: string;
  kind: string;
  sku: string | null;
  productCode: string | null;
};

export function GalleryBrowser({
  assets,
  categories,
  brands,
  filters,
}: {
  assets: Asset[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  filters: { q: string; kind: string; view: string; categoryId: string; brandId: string };
}) {
  const [state, action, pending] = useActionState(uploadGalleryAssets, null as ActionNotice | null);

  return (
    <div className="space-y-5">
      <form action={action} className="pvrd-card space-y-3 p-4 sm:p-5" encType="multipart/form-data">
        <h2 className="font-heading text-base font-semibold">Bulk upload</h2>
        <p className="text-sm text-muted-foreground">
          Assign a category (or brand for logos) during upload. Images are stored centrally for every admin device.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Kind</span>
            <select name="kind" className="pvrd-select" defaultValue="product" required>
              <option value="product">Product</option>
              <option value="category">Category</option>
              <option value="brand">Brand</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Category</span>
            <select name="categoryId" className="pvrd-select" defaultValue="">
              <option value="">Select…</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Brand</span>
            <select name="brandId" className="pvrd-select" defaultValue="">
              <option value="">Select…</option>
              {brands.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Display name prefix</span>
            <Input name="name" placeholder="Optional" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">SKU</span>
            <Input name="sku" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Product code</span>
            <Input name="productCode" />
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2 lg:col-span-3">
            <span className="font-medium">Images</span>
            <Input name="files" type="file" accept="image/jpeg,image/png,image/webp" multiple required />
          </label>
        </div>
        {state?.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
        {state?.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Uploading…" : "Upload to gallery"}
        </Button>
      </form>

      <form className="flex flex-wrap items-end gap-2" action="/admin/gallery">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Search</span>
          <Input name="q" defaultValue={filters.q} placeholder="Name, SKU, product code" className="w-56" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Kind</span>
          <select name="kind" className="pvrd-select" defaultValue={filters.kind}>
            <option value="">All</option>
            <option value="product">Product</option>
            <option value="category">Category</option>
            <option value="brand">Brand</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Category</span>
          <select name="categoryId" className="pvrd-select" defaultValue={filters.categoryId}>
            <option value="">All</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">View</span>
          <select name="view" className="pvrd-select" defaultValue={filters.view}>
            <option value="grid">Grid</option>
            <option value="list">List</option>
          </select>
        </label>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>

      {assets.length === 0 ? (
        <p className="text-sm text-muted-foreground">No gallery uploads match these filters.</p>
      ) : filters.view === "list" ? (
        <div className="pvrd-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Image</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Kind</th>
                <th className="px-4 py-3">SKU / Code</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {assets.map((asset) => (
                <tr key={asset.id}>
                  <td className="px-4 py-2">
                    <img src={asset.url} alt="" className="size-12 rounded-md object-cover" />
                  </td>
                  <td className="px-4 py-2 font-medium">{asset.name}</td>
                  <td className="px-4 py-2 capitalize">{asset.kind}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {[asset.sku, asset.productCode].filter(Boolean).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {assets.map((asset) => (
            <div key={asset.id} className="space-y-1">
              <img src={asset.url} alt="" className="aspect-square w-full rounded-lg border border-border object-cover" />
              <p className="truncate text-xs font-medium">{asset.name}</p>
              <p className="truncate text-[10px] capitalize text-muted-foreground">{asset.kind}</p>
            </div>
          ))}
        </div>
      )}

      <p className={cn("text-xs text-muted-foreground")}>
        Tip: copy an image URL from the browser and paste it into product forms, or open{" "}
        <Link href="/admin/products/new" className="text-primary hover:underline">
          Add product
        </Link>{" "}
        after uploading.
      </p>
    </div>
  );
}

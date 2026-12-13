"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type GalleryPick = { id: string; name: string; url: string };

export function GalleryPicker({
  assets,
  onPick,
}: {
  assets: GalleryPick[];
  onPick: (asset: GalleryPick) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assets.slice(0, 24);
    return assets
      .filter((asset) => asset.name.toLowerCase().includes(q) || asset.url.toLowerCase().includes(q))
      .slice(0, 24);
  }, [assets, query]);

  if (assets.length === 0) {
    return <p className="text-sm text-muted-foreground">No gallery images yet. Upload some under Gallery.</p>;
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={() => setOpen((value) => !value)}>
        {open ? "Hide gallery" : "Pick from gallery"}
      </Button>
      {open ? (
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search gallery by name…"
            className="mb-3"
          />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {filtered.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="overflow-hidden rounded-lg border border-border bg-white text-left hover:ring-2 hover:ring-primary/30"
                onClick={() => onPick(asset)}
                title={asset.name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.url} alt="" className="aspect-square w-full object-cover" />
                <span className="line-clamp-1 px-1.5 py-1 text-[10px] text-muted-foreground">{asset.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

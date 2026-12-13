"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { reorderCategories } from "@/lib/actions/categories";

type Row = {
  id: string;
  name: string;
  status: string;
  imageUrl: string;
  productCount: number;
  subcategoryCount: number;
  sortOrder: number;
};

export function CategoryReorderList({ categories }: { categories: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(categories);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setRows(next);
    startTransition(async () => {
      setError(null);
      const result = await reorderCategories(next.map((row) => row.id));
      if (result?.error) {
        setError(result.error);
        setRows(categories);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="pvrd-card overflow-hidden">
      {error ? <p className="border-b border-border px-4 py-2 text-sm text-destructive">{error}</p> : null}
      <ul className="divide-y divide-border">
        {rows.map((category, index) => (
          <li key={category.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
            <img
              src={category.imageUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-md border border-border object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/admin/categories/${category.id}`} className="truncate font-medium hover:underline">
                  {category.name}
                </Link>
                <StatusBadge value={category.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                {category.productCount} products · {category.subcategoryCount} subcategories
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={pending || index === 0}
                aria-label={`Move ${category.name} up`}
                onClick={() => move(index, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={pending || index === rows.length - 1}
                aria-label={`Move ${category.name} down`}
                onClick={() => move(index, 1)}
              >
                <ArrowDown />
              </Button>
              <Button type="button" variant="outline" size="icon-sm" render={<Link href={`/admin/categories/${category.id}`} />}>
                <Pencil />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

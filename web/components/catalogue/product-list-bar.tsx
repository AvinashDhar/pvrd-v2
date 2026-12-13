"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Check, SlidersHorizontal, X } from "lucide-react";
import { beginAppNavigation } from "@/components/brand/navigation-signal";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const sorts = [
  { id: "relevance", label: "Relevance" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "name", label: "Name" },
] as const;

type CategoryOption = {
  slug: string;
  name: string;
  products: number;
  subcategories: { slug: string; name: string; products: number }[];
};

type BrandOption = {
  name: string;
  products: number;
};

function productsHref(input: {
  query?: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  sort?: string;
}) {
  const params = new URLSearchParams();
  if (input.query) params.set("q", input.query);
  if (input.category) params.set("category", input.category);
  if (input.category && input.subcategory) params.set("subcategory", input.subcategory);
  if (input.brand) params.set("brand", input.brand);
  if (input.sort && input.sort !== "relevance") params.set("sort", input.sort);
  const search = params.toString();
  return search ? `/products?${search}` : "/products";
}

export function ProductListBar({
  categories,
  brands = [],
  query = "",
  category = "",
  subcategory = "",
  brand = "",
  sort = "relevance",
  showRates = true,
}: {
  categories: CategoryOption[];
  brands?: BrandOption[];
  query?: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  sort?: string;
  showRates?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"sort" | "filter" | null>(null);
  const availableSorts = showRates
    ? sorts
    : sorts.filter((item) => item.id !== "price-asc" && item.id !== "price-desc");
  const activeSort = availableSorts.some((item) => item.id === sort) ? sort : "relevance";
  const filters = (category ? 1 : 0) + (subcategory ? 1 : 0) + (brand ? 1 : 0);
  const selectedCategory = categories.find((item) => item.slug === category);
  const selectedSubcategory = selectedCategory?.subcategories.find((item) => item.slug === subcategory);
  const categoryLabel = selectedCategory
    ? selectedSubcategory
      ? `${selectedCategory.name} · ${selectedSubcategory.name}`
      : selectedCategory.name
    : category || null;

  function visit(next: { category?: string; subcategory?: string; brand?: string; sort?: string }) {
    const nextCategory = next.category === undefined ? category : next.category;
    const nextSubcategory =
      next.subcategory === undefined
        ? next.category !== undefined && next.category !== category
          ? ""
          : subcategory
        : next.subcategory;
    const nextBrand = next.brand === undefined ? brand : next.brand;
    const nextSort = next.sort === undefined ? activeSort : next.sort;
    const href = productsHref({
      query,
      category: nextCategory,
      subcategory: nextSubcategory,
      brand: nextBrand,
      sort: nextSort,
    });
    beginAppNavigation(href);
    router.push(href);
    setOpen(null);
  }

  return (
    <>
      <div className="flex border-y border-[#ececec] bg-white sm:rounded-xl sm:border">
        <button
          type="button"
          onClick={() => setOpen("sort")}
          className="flex h-12 flex-1 items-center justify-center gap-2 text-sm font-semibold text-[#222] transition-colors hover:bg-[#f6f8fa] active:bg-[#e8eef3]"
        >
          <ArrowUpDown className="size-4" />
          Sort
        </button>
        <div className="w-px self-stretch bg-[#ececec]" />
        <button
          type="button"
          onClick={() => setOpen("filter")}
          className="relative flex h-12 flex-1 items-center justify-center gap-2 text-sm font-semibold text-[#222] transition-colors hover:bg-[#f6f8fa] active:bg-[#e8eef3]"
        >
          <span className="relative">
            <SlidersHorizontal className="size-4" />
            {filters > 0 ? (
              <span className="absolute -top-2 -right-2 grid size-4 place-items-center rounded-full bg-[#e11d2e] text-[10px] font-bold text-white">
                {filters}
              </span>
            ) : null}
          </span>
          Filter
        </button>
      </div>

      {categoryLabel || brand ? (
        <div className="mt-3 flex flex-wrap gap-2 px-4 sm:px-0">
          {categoryLabel ? (
            <button
              type="button"
              onClick={() => visit({ category: "", subcategory: "" })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#003c6c]/15 bg-secondary px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-[#dfe8f0]"
            >
              <span>{categoryLabel}</span>
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
          {brand ? (
            <button
              type="button"
              onClick={() => visit({ brand: "" })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#003c6c]/15 bg-secondary px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-[#dfe8f0]"
            >
              <span>Brand: {brand}</span>
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {open === "sort" ? (
      <Sheet open onOpenChange={(value) => { if (!value) setOpen(null); }}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-6">
          <SheetHeader>
            <SheetTitle>Sort</SheetTitle>
          </SheetHeader>
          <div className="grid gap-1 px-4">
            {availableSorts.map((item) => {
              const selected = item.id === activeSort;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => visit({ sort: item.id })}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-secondary",
                    selected ? "bg-secondary text-primary" : "text-[#222]",
                  )}
                >
                  {item.label}
                  {selected ? <Check className="size-4" /> : null}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
      ) : null}

      {open === "filter" ? (
      <Sheet open onOpenChange={(value) => { if (!value) setOpen(null); }}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Filter products</SheetTitle>
          </SheetHeader>
          <div className="grid gap-1 overflow-y-auto px-4 pb-6">
            <button
              type="button"
              onClick={() => visit({ category: "", subcategory: "", brand: "" })}
              className={cn(
                "flex items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-secondary",
                category || brand ? "text-[#222]" : "bg-secondary text-primary",
              )}
            >
              All products
              {category || brand ? null : <Check className="size-4" />}
            </button>
            {brands.length > 0 ? (
              <div className="mt-2 space-y-1 border-t border-[#ececec] pt-3">
                <p className="px-3 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Brand
                </p>
                <button
                  type="button"
                  onClick={() => visit({ brand: "" })}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-secondary",
                    brand ? "text-[#222]" : "bg-secondary text-primary",
                  )}
                >
                  All brands
                  {brand ? null : <Check className="size-4 text-primary" />}
                </button>
                {brands.map((item) => {
                  const brandSelected = item.name.trim().toLowerCase() === brand.trim().toLowerCase();
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => visit({ brand: item.name })}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-secondary",
                        brandSelected ? "bg-secondary text-primary" : "text-[#222]",
                      )}
                    >
                      <span className="min-w-0 truncate">{item.name}</span>
                      <span className="flex shrink-0 items-center gap-2 text-[#8a9199]">
                        {item.products}
                        {brandSelected ? <Check className="size-4 text-primary" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            <p className="mt-2 border-t border-[#ececec] px-3 pt-3 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Category
            </p>
            {categories.map((item) => {
              const selected = item.slug === category && !subcategory;
              return (
                <div key={item.slug} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => visit({ category: item.slug, subcategory: "" })}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors hover:bg-muted active:bg-secondary",
                      selected ? "bg-secondary text-primary" : "text-[#222]",
                    )}
                  >
                    <span className="min-w-0 truncate">{item.name}</span>
                    <span className="flex shrink-0 items-center gap-2 text-[#8a9199]">
                      {item.products}
                      {selected ? <Check className="size-4 text-primary" /> : null}
                    </span>
                  </button>
                  {item.slug === category && item.subcategories.length > 0 ? (
                    <div className="ml-3 space-y-1 border-l border-[#ececec] pl-3">
                      {item.subcategories.map((child) => {
                        const childSelected = child.slug === subcategory;
                        return (
                          <button
                            key={child.slug}
                            type="button"
                            onClick={() => visit({ category: item.slug, subcategory: child.slug })}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted active:bg-secondary",
                              childSelected ? "bg-secondary font-medium text-primary" : "text-[#444]",
                            )}
                          >
                            <span className="min-w-0 truncate">{child.name}</span>
                            <span className="flex shrink-0 items-center gap-2 text-[#8a9199]">
                              {child.products}
                              {childSelected ? <Check className="size-4 text-primary" /> : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
      ) : null}
    </>
  );
}

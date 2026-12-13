"use client";

import { Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { CategoryCard } from "@/components/catalogue/category-card";
import { useCatalogueSearch } from "@/components/catalogue/catalogue-search";

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  products: number;
  image: string;
};

export function CategoriesStorefront({ categories }: { categories: CategoryItem[] }) {
  const { openSearch } = useCatalogueSearch();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((category) => category.name.toLowerCase().includes(term));
  }, [categories, query]);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    openSearch(query);
  }

  return (
    <div className="mt-6 sm:mt-8">
      <form role="search" className="relative" onSubmit={submit}>
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search categories and products"
          placeholder="Search categories or products…"
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 w-full rounded-full border border-[#003c6c]/12 bg-white pr-20 pl-11 text-base text-primary outline-none placeholder:text-muted-foreground focus:border-lime focus:ring-3 focus:ring-lime/30"
        />
        <button
          type="submit"
          aria-label="Search products"
          className="absolute top-1/2 right-1.5 h-9 -translate-y-1/2 rounded-full bg-lime px-3 text-sm font-semibold text-primary"
        >
          Search
        </button>
      </form>
      <p className="mt-2 px-1 text-sm text-muted-foreground" aria-live="polite">
        {query.trim()
          ? filtered.length
            ? `${filtered.length} ${filtered.length === 1 ? "category" : "categories"}`
            : "No categories match — press Search for products"
          : `${categories.length} categories`}
      </p>

      {filtered.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((category) => (
            <CategoryCard
              key={category.id}
              name={category.name}
              products={category.products}
              image={category.image}
              href={`/products?category=${category.slug}`}
            />
          ))}
        </div>
      ) : (
        <p className="mt-8 text-sm text-muted-foreground">
          No categories match “{query.trim()}”. Try another name, or search products above.
        </p>
      )}
    </div>
  );
}

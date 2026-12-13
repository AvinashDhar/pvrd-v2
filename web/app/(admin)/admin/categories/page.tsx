import Link from "next/link";
import { Layers3, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/admin/stat-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { CategoryReorderList } from "@/components/admin/category-reorder-list";
import { listCategories } from "@/lib/catalogue/queries";
import { fallbackImage } from "@/lib/media";

export default async function CategoriesPage() {
  const categories = await listCategories();
  const active = categories.filter((category) => category.status === "active").length;
  const hidden = categories.filter((category) => category.status !== "active").length;

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total categories" value={categories.length} icon={Layers3} tone="blue" />
        <StatCard label="Active" value={active} icon={Layers3} tone="green" />
        <StatCard label="Hidden" value={hidden} icon={Layers3} tone="orange" />
        <StatCard
          label="With variants"
          value={categories.filter((category) => category.variantFields.length > 0).length}
          icon={Layers3}
          tone="purple"
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Compact list with drag handles. Order is reflected on the User App and Website.
        </p>
        <Button render={<Link href="/admin/categories/new" />}>
          <Plus data-icon="inline-start" />
          Add category
        </Button>
      </div>

      <CategoryReorderList
        categories={categories.map((category) => ({
          id: category.id,
          name: category.name,
          status: category.status,
          imageUrl: category.imageUrl || fallbackImage,
          productCount: category.productCount,
          subcategoryCount: category.subcategories.length,
          sortOrder: category.sortOrder ?? 0,
        }))}
      />
    </div>
  );
}

import { publicCategories } from "@/lib/catalogue";
import { getUserSession } from "@/lib/auth/session";
import { GuestOffer } from "@/components/catalogue/account-benefits";
import { PageHero } from "@/components/catalogue/page-hero";
import { CategoriesStorefront } from "@/components/catalogue/categories-storefront";

export default async function PublicCategoriesPage() {
  const [categories, account] = await Promise.all([publicCategories(), getUserSession()]);
  return (
    <main className="pvrd-page">
      <PageHero
        title="Categories"
        description="Find the right hardware family, then jump into products and catalogues."
      />
      {account ? null : (
        <div className="mt-5">
          <GuestOffer next="/categories" />
        </div>
      )}
      <CategoriesStorefront
        categories={categories.map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          products: category.products,
          image: category.image,
        }))}
      />
    </main>
  );
}

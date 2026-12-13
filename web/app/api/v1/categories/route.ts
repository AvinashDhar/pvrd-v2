import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/api/http";
import { publicCategories, type PublicSubcategoryNode } from "@/lib/catalogue";

function presentSubcategory(item: PublicSubcategoryNode, request: Request): PublicSubcategoryNode {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    products: item.products,
    image: absoluteUrl(request, item.image) ?? item.image,
    parentId: item.parentId,
    children: item.children.map((child) => presentSubcategory(child, request)),
  };
}

export async function GET(request: Request) {
  const categories = await publicCategories();
  return NextResponse.json({
    data: categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      products: category.products,
      status: category.status,
      image: absoluteUrl(request, category.image),
      subcategories: category.subcategories.map((item) => presentSubcategory(item, request)),
      allSubcategories: category.allSubcategories.map((item) => ({
        ...item,
        image: absoluteUrl(request, item.image) ?? item.image,
      })),
    })),
  });
}

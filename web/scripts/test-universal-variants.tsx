/**
 * Local UI + pricing verification for Universal Product Variant System.
 * Run: npx tsx scripts/test-universal-variants.tsx
 */
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { categorySchemas } from "../lib/categories/field-schemas";
import type { CatalogueVariant } from "../lib/catalogue/variants";

process.env.DATABASE_URL ||= "mysql://test:test@127.0.0.1:3306/test";

const mockRouter = {
  bfcacheId: "test",
  back: () => {},
  forward: () => {},
  prefetch: async () => {},
  push: () => {},
  refresh: () => {},
  replace: () => {},
};

async function run() {
  const { ProductForm } = await import("../components/admin/product-form");
  const { ProductShowcase } = await import("../components/catalogue/product-showcase");
  const { ProductCard } = await import("../components/catalogue/product-card");
  const { presentCard, presentProduct } = await import("../lib/api/present");

const wardrobe = categorySchemas.find((c) => c.slug === "wardrobe-fittings")!;
assert(wardrobe, "wardrobe-fittings schema exists");

const formHtml = renderToStaticMarkup(
  <ProductForm
    categories={[
      {
        id: "cat-wardrobe",
        name: wardrobe.name,
        status: "active",
        fields: wardrobe.fields,
        variantFields: wardrobe.variantFields,
        subcategories: [],
      },
    ]}
    brands={[{ id: "b1", name: "PVRD" }]}
    product={{
      id: "prod-1",
      categoryId: "cat-wardrobe",
      subcategoryId: null,
      brandId: "b1",
      name: "Wardrobe Rail",
      sku: "WR-1",
      mrp: "500",
      price: "300",
      contractorPrice: "340",
      consumerPrice: "450",
      contractorDiscount: "10",
      consumerDiscount: "10",
      points: 10,
      description: "Parent-only description",
      status: "active",
      attributes: { size: "96mm", finish: "XYZ" },
      images: [{ id: "img-1", url: "/img/parent.jpg", isPrimary: true }],
      variants: [
        {
          id: "var-1",
          values: {
            name: "Wardrobe Rail",
            finish: "XYZ",
            size: "96mm",
            mrp: "500",
            price: "300",
            contractorPrice: "340",
            consumerPrice: "450",
          },
          copy: {},
        },
      ],
    }}
  />,
);

assert(formHtml.includes("+ Add variant"), "Wardrobe Fittings product form renders + Add variant button");
assert(formHtml.includes("+ Add field"), "Product form renders + Add field button");
assert(formHtml.includes("Variant · Finish"), "Variant card includes Finish field");
assert(formHtml.includes("Variant · Size"), "Variant card includes Size field");
assert(formHtml.includes("Variant · MRP"), "Variant card includes MRP field");
assert(formHtml.includes("Variant · Trade price"), "Variant card includes Trade price field");
assert(formHtml.includes("Variant · Contractor price"), "Variant card includes Contractor price field");
assert(formHtml.includes("Variant · Consumer price"), "Variant card includes Consumer price field");
assert(!formHtml.includes("Variant · Description"), "Variant card excludes Description");
assert(!formHtml.includes("Variant · Attributes"), "Variant card excludes Attributes");

const variants: CatalogueVariant[] = [
  {
    id: "v1",
    name: "Cabinet Handle",
    modelNumber: "1234",
    finish: "XYZ",
    size: "96mm",
    sku: "CH-96",
    price: "180",
    contractorPrice: "200",
    consumerPrice: "240",
    mrp: "260",
    image: "/img/xyz-96.jpg",
    points: "10",
    packing: null,
    unit: null,
    specs: [
      { key: "finish", label: "Finish", value: "XYZ" },
      { key: "size", label: "Size", value: "96mm" },
    ],
  },
  {
    id: "v2",
    name: "Cabinet Handle",
    modelNumber: "1234",
    finish: "Antique",
    size: "160mm",
    sku: "CH-160",
    price: "310",
    contractorPrice: "350",
    consumerPrice: "420",
    mrp: "480",
    image: "/img/ant-160.jpg",
    points: "20",
    packing: null,
    unit: null,
    specs: [
      { key: "finish", label: "Finish", value: "Antique" },
      { key: "size", label: "Size", value: "160mm" },
    ],
  },
];

function renderShowcase(
  audience: "guest" | "consumer" | "retailer" | "contractor",
  initialVariantId: string | null = null,
  showRates = true,
) {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={mockRouter}>
      <ProductShowcase
        productId="p1"
        baseName="Cabinet Handle"
        parentModelNumber={null}
        parentFinish="XYZ"
        parentSize="96mm"
        categoryLine="Cabinet Handles"
        brand="PVRD"
        sku="CH-PARENT"
        mrp={999}
        showRates={showRates}
        audience={audience}
        trade={audience === "retailer" || audience === "contractor"}
        description="Solid brass handle."
        specs={[]}
        images={["/img/parent.jpg"]}
        variants={variants.map((variant) => ({
          ...variant,
          price: null,
          contractorPrice: null,
          consumerPrice: null,
        }))}
        initialVariantId={initialVariantId}
        signedIn={audience !== "guest"}
      />
    </AppRouterContext.Provider>,
  );
}

function priceBlock(html: string) {
  return html.match(/data-testid="product-price">([\s\S]*?)<\/p>/)?.[1] ?? "";
}

// Opening the product with no variant shows the parent. Variant links still select that variant.
const defaultGuest = renderShowcase("guest");
assert(defaultGuest.includes("96mm Cabinet Handle XYZ"), "Default title follows Size Parent Finish");
assert(priceBlock(defaultGuest).includes("999") && priceBlock(defaultGuest).includes("/CH-PARENT"), "Guest sees the parent MRP (999) and SKU (/CH-PARENT)");
assert(defaultGuest.includes("This product"), "Parent stays selectable beside its variants");
assert(!defaultGuest.includes("240") && !defaultGuest.includes("180"), "Guest never sees discounted consumer/trade price");
assert(
  !defaultGuest.includes("Consumer price") && !defaultGuest.includes("Trade price") && !defaultGuest.includes("Contractor price"),
  "Audience price label does not appear",
);
assert(!defaultGuest.includes("% off"), "Discount percentage badge does not appear on catalogue");
assert(
  defaultGuest.includes(">XYZ") && defaultGuest.includes(">Antique"),
  "All finishes remain visible in picker even when variants have diagonal finish/size pairs",
);
assert(
  defaultGuest.includes(">96mm") && defaultGuest.includes(">160mm"),
  "All sizes remain visible in picker even when variants have diagonal finish/size pairs",
);

// Variant 2 selected across all 4 audience tiers — only MRP is shown on catalogue
for (const tier of ["guest", "consumer", "retailer", "contractor"] as const) {
  const html = renderShowcase(tier, "v2");
  const price = priceBlock(html);
  assert(html.includes("160mm Cabinet Handle Antique"), `${tier} sees Variant 2 title`);
  assert(price.includes("₹480") && price.includes("/CH-160"), `${tier} sees v2 MRP 480 and /CH-160`);
  assert(!html.includes("₹420") && !html.includes("₹350") && !html.includes("₹310"), `${tier} never sees discounted price on catalogue`);
  assert(!price.includes("₹999") && !price.includes("₹260"), `${tier} header stays on v2 MRP`);
  assert(
    !html.includes("Consumer price") && !html.includes("Trade price") && !html.includes("Contractor price"),
    `${tier} never sees audience price label`,
  );
}

// When showRates is false, rates and /SKU price suffix are hidden on storefront
const ratesHiddenHtml = renderShowcase("retailer", "v2", false);
assert(!ratesHiddenHtml.includes("data-testid=\"product-price\""), "Price block hidden when showRates=false");
assert(!ratesHiddenHtml.includes("480") && !ratesHiddenHtml.includes("/CH-160"), "MRP and /SKU hidden when showRates=false");

// ProductCard renders MRP + /SKU with no Trade/Price label or discount badge, and respects showRates=false
const cardHtml = renderToStaticMarkup(
  <AppRouterContext.Provider value={mockRouter}>
    <ProductCard
      product={{
        id: "p2",
        name: "Curtain Bracket ABS Manjira Green",
        brand: "PVRD",
        category: "Curtain Brackets",
        mrp: 80,
        price: 80,
        sku: "Set",
        image: "/img/bracket.jpg",
      }}
      trade
      showRates
    />
  </AppRouterContext.Provider>,
);
assert(cardHtml.includes("₹80") && cardHtml.includes("/Set"), "ProductCard renders price and /Set SKU");
assert(!cardHtml.includes("Trade") && !cardHtml.includes("% off"), "ProductCard hides Trade label and discount badge");

const hiddenCardHtml = renderToStaticMarkup(
  <AppRouterContext.Provider value={mockRouter}>
    <ProductCard
      product={{
        id: "p2",
        name: "Curtain Bracket ABS Manjira Green",
        brand: "PVRD",
        category: "Curtain Brackets",
        mrp: 80,
        price: 80,
        sku: "Set",
        image: "/img/bracket.jpg",
      }}
      trade
      showRates={false}
    />
  </AppRouterContext.Provider>,
);
assert(!hiddenCardHtml.includes("₹80") && !hiddenCardHtml.includes("/Set"), "ProductCard hides rates when showRates=false");

// API presentation pricing checks — MRP only on catalogue API, respects showRates
const req = new Request("https://ompvrd.example/api/v1/products/p1");
const baseProductPayload = {
  id: "p1",
  name: "Cabinet Handle",
  baseName: "Cabinet Handle",
  brand: "PVRD",
  category: "Cabinet Handles",
  categorySlug: "cabinet-handles",
  price: 888,
  mrp: 999,
  contractorPrice: 850,
  consumerPrice: 950,
  image: "/img/parent.jpg",
  sku: "CH-PARENT",
  description: "Solid brass handle.",
  specs: [],
  variants,
};
const apiContractor = presentProduct(baseProductPayload, true, req, "contractor");
assert(apiContractor.variants[1]?.sellingPrice === 480, "API contractor sellingPrice for v2 is MRP 480");
assert(apiContractor.variants[1]?.name === "160mm Cabinet Handle Antique", "API v2 name follows Size Parent Finish");
assert(!("price" in apiContractor.variants[1]!), "API hides trade price on catalogue product variants");
const apiConsumer = presentProduct(baseProductPayload, false, req, "consumer");
assert(apiConsumer.variants[1]?.sellingPrice === 480, "API consumer sellingPrice for v2 is MRP 480");
assert(!("price" in apiConsumer.variants[1]!), "API hides trade price from consumer accounts");
const apiHiddenRates = presentProduct(baseProductPayload, true, req, "retailer", { showRates: false });
assert(apiHiddenRates.mrp === null && apiHiddenRates.price === null, "API hides rates when showRates=false");
assert(apiHiddenRates.variants[1]?.sellingPrice === null, "API hides variant sellingPrice when showRates=false");

const cardContractor = presentCard(
  {
    id: "p1",
    variantId: "v2",
    name: "Cabinet Handle Antique 160mm",
    brand: "PVRD",
    category: "Cabinet Handles",
    categorySlug: "cabinet-handles",
    mrp: 480,
    price: 310,
    contractorPrice: 350,
    consumerPrice: 420,
    image: "/img/ant-160.jpg",
    sku: "CH-160",
  },
  true,
  req,
  "contractor",
);
assert(cardContractor.price === 480 && cardContractor.mrp === 480, "Card resolves MRP 480 for all catalogue users");
assert(cardContractor.priceLabel === "MRP" && cardContractor.discountPercent === 0, "Card priceLabel is MRP with 0 discount");

console.log("All universal variant UI & pricing verification checks passed.");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

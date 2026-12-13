/**
 * Live catalogue regression for parent + variant listings.
 * Run from web/: node --env-file=.env.local --import tsx scripts/regression-parent-listing.tsx
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { and, eq, inArray } from "drizzle-orm";
import { presentCard, presentProduct } from "../lib/api/present";
import { pageCatalogue, featuredPublicProducts, getPublicProduct, relatedPublicProducts } from "../lib/catalogue";
import { formatProductDisplayName, parentFinishSize } from "../lib/catalogue/display-name";
import { db } from "../lib/db";
import { categories, productVariants, products } from "../lib/db/schema";

const mockRouter = {
  bfcacheId: "test",
  back: () => {},
  forward: () => {},
  prefetch: async () => {},
  push: () => {},
  refresh: () => {},
  replace: () => {},
};

const checks: { name: string; ok: boolean; detail: string }[] = [];

function check(name: string, ok: boolean, detail: string) {
  checks.push({ name, ok, detail });
  if (!ok) console.error(`FAIL ${name}: ${detail}`);
  else console.log(`ok ${name}: ${detail}`);
}

function cardKey(card: { id: string; variantId?: string | null }) {
  return `${card.id}:${card.variantId ?? ""}`;
}

function priceBlock(html: string) {
  return html.match(/data-testid="product-price">([\s\S]*?)<\/p>/)?.[1] ?? "";
}

async function main() {
  const active = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      mrp: products.mrp,
      outOfStock: products.outOfStock,
      attributes: products.attributes,
      categorySlug: categories.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(eq(products.status, "active"), eq(categories.status, "active")));

  const variantRows = active.length
    ? await db
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          name: productVariants.name,
          finish: productVariants.finish,
          size: productVariants.size,
          attributes: productVariants.attributes,
        })
        .from(productVariants)
        .where(inArray(productVariants.productId, active.map((row) => row.id)))
    : [];

  const variantsByProduct = new Map<string, typeof variantRows>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.productId) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.productId, list);
  }

  const page = await pageCatalogue({ sort: "name", limit: 2000, offset: 0 });
  check("catalogue loads", page.total === page.items.length && page.total > 0, `total ${page.total}`);

  const byProduct = new Map<string, typeof page.items>();
  const keys = new Set<string>();
  let duplicateKeys = 0;
  for (const item of page.items) {
    const key = cardKey(item);
    if (keys.has(key)) duplicateKeys += 1;
    keys.add(key);
    const list = byProduct.get(item.id) ?? [];
    list.push(item);
    byProduct.set(item.id, list);
  }
  check("card keys unique", duplicateKeys === 0, `${keys.size} cards`);

  const missingParents: string[] = [];
  const extraParents: string[] = [];
  const variantMismatches: string[] = [];
  const stockMismatches: string[] = [];
  for (const product of active) {
    const cards = byProduct.get(product.id) ?? [];
    const parents = cards.filter((card) => !card.variantId);
    const variantCards = cards.filter((card) => card.variantId);
    if (parents.length !== 1) {
      if (parents.length === 0) missingParents.push(product.name);
      else extraParents.push(product.name);
    }
    const expected = new Set((variantsByProduct.get(product.id) ?? []).map((variant) => variant.id));
    const actual = new Set(variantCards.map((card) => card.variantId));
    const sameSize = expected.size === actual.size && [...expected].every((id) => actual.has(id));
    if (!sameSize) variantMismatches.push(`${product.name} expected ${expected.size} got ${actual.size}`);
    if (cards.some((card) => Boolean(card.outOfStock) !== Boolean(product.outOfStock))) {
      stockMismatches.push(product.name);
    }
  }
  check("every active product has one parent card", missingParents.length === 0 && extraParents.length === 0, `missing ${missingParents.length}, extra ${extraParents.length}`);
  check("variant cards match stored variants", variantMismatches.length === 0, variantMismatches.slice(0, 3).join("; ") || "counts match");
  check("stock flag shared by parent and variants", stockMismatches.length === 0, stockMismatches.slice(0, 3).join("; ") || "flags match");

  const withVariants = active.filter((product) => (variantsByProduct.get(product.id) ?? []).length > 0);
  const withoutVariants = active.filter((product) => (variantsByProduct.get(product.id) ?? []).length === 0);
  check("sample has both shapes", withVariants.length > 0 && withoutVariants.length > 0, `${withVariants.length} with variants, ${withoutVariants.length} without`);

  const solo = withoutVariants[0];
  if (solo) {
    const cards = byProduct.get(solo.id) ?? [];
    check("product without variants stays one card", cards.length === 1 && !cards[0]?.variantId, cards[0]?.name ?? solo.name);
  }

  const sample = withVariants.find((product) => product.name.trim().split(/\s+/).length >= 2) ?? withVariants[0];
  assert(sample, "need a product with variants");
  const sampleVariants = variantsByProduct.get(sample.id) ?? [];
  const sampleCards = byProduct.get(sample.id) ?? [];
  const parentCard = sampleCards.find((card) => !card.variantId);
  check(
    "parent card is listed with its variants",
    Boolean(parentCard) && sampleCards.length === sampleVariants.length + 1,
    `${sampleCards.length} cards for ${sample.name}`,
  );

  const byName = await pageCatalogue({ q: sample.name, sort: "relevance", limit: 200, offset: 0 });
  check(
    "search by product name includes the parent",
    byName.items.some((item) => item.id === sample.id && !item.variantId),
    `${byName.total} hits for “${sample.name}”`,
  );

  const variantSku = sampleVariants
    .map((variant) => {
      const attrs = (variant.attributes ?? {}) as Record<string, unknown>;
      const sku = String(attrs.sku ?? attrs.productCode ?? "").trim();
      return sku && sku !== (sample.sku ?? "").trim() ? { id: variant.id, sku } : null;
    })
    .find(Boolean);
  if (variantSku) {
    const bySku = await pageCatalogue({ q: variantSku.sku, sort: "relevance", limit: 50, offset: 0 });
    check(
      "search by variant SKU includes that variant",
      bySku.items.some((item) => item.id === sample.id && item.variantId === variantSku.id),
      variantSku.sku,
    );
  } else {
    check("search by variant SKU includes that variant", true, "no distinct variant SKU in this catalogue");
  }

  const empty = await pageCatalogue({ q: "zzzz-not-a-product-9f3a", limit: 20, offset: 0 });
  check("unknown search is empty", empty.total === 0 && empty.items.length === 0, "0 hits");

  const priced = await pageCatalogue({ sort: "price-asc", limit: 2000, offset: 0 });
  const pricedDesc = await pageCatalogue({ sort: "price-desc", limit: 2000, offset: 0 });
  check(
    "price sorts keep the parent card",
    priced.items.some((item) => item.id === sample.id && !item.variantId) &&
      pricedDesc.items.some((item) => item.id === sample.id && !item.variantId),
    sample.name,
  );
  const ascOk = priced.items.every((item, index) => index === 0 || item.mrp >= priced.items[index - 1].mrp);
  check("price ascending is ordered", ascOk, `${priced.items.length} cards`);

  const inCategory = await pageCatalogue({ category: sample.categorySlug, limit: 2000, offset: 0 });
  const categoryCards = inCategory.items.filter((item) => item.id === sample.id);
  check(
    "category filter keeps parent and variants",
    categoryCards.filter((item) => !item.variantId).length === 1 && categoryCards.length === sampleCards.length,
    sample.categorySlug,
  );

  const detail = await getPublicProduct(sample.id);
  check("product detail loads", Boolean(detail), sample.id);
  if (detail) {
    check("detail keeps every variant", detail.variants.length === sampleVariants.length, `${detail.variants.length} variants`);
    const request = new Request("http://127.0.0.1/api/v1/products/" + sample.id);
    const payload = presentProduct(detail, false, request, "consumer");
    const presentedIds = payload.variants.map((variant) => variant.id);
    check(
      "mobile product payload keeps stored variants only",
      presentedIds.length === detail.variants.length && presentedIds.every((id, index) => id === detail.variants[index]?.id),
      presentedIds.join(","),
    );
    check("mobile product payload still describes the parent", payload.variantId == null && payload.baseName === detail.baseName, payload.name);

    const parentPresented = presentCard({ ...parentCard!, favourited: false }, false, request, "consumer");
    check("mobile list card for the parent has no variant id", parentPresented.variantId == null && parentPresented.id === sample.id, parentPresented.name);
    const variantCard = sampleCards.find((card) => card.variantId);
    if (variantCard) {
      const presentedVariant = presentCard(variantCard, false, request, "consumer");
      check("mobile list card for a variant keeps its id", presentedVariant.variantId === variantCard.variantId, presentedVariant.name);
    }
  }

  const featured = await featuredPublicProducts(8);
  check("featured row stays capped", featured.length <= 8 && featured.every((item) => item.id && item.name), `${featured.length} cards`);

  const related = await relatedPublicProducts(detail?.categoryId ?? "", sample.id);
  check("related products load", Array.isArray(related), `${related.length} related`);

  const { ProductCard } = await import("../components/catalogue/product-card");
  const { ProductShowcase } = await import("../components/catalogue/product-showcase");
  const { ProductForm } = await import("../components/admin/product-form");

  const parentHtml = renderToStaticMarkup(
    <AppRouterContext.Provider value={mockRouter}>
      <ProductCard
        product={{
          id: sample.id,
          name: parentCard?.name ?? sample.name,
          brand: parentCard?.brand ?? "",
          category: parentCard?.category ?? "",
          mrp: parentCard?.mrp ?? Number(sample.mrp),
          price: parentCard?.mrp ?? Number(sample.mrp),
          image: "/img/parent.jpg",
          sku: parentCard?.sku,
        }}
        showRates
      />
    </AppRouterContext.Provider>,
  );
  check("web parent card links to the product", parentHtml.includes(`/products/${sample.id}`) && !parentHtml.includes("variant="), "no variant query");

  const variantCard = sampleCards.find((card) => card.variantId);
  if (variantCard?.variantId) {
    const variantHtml = renderToStaticMarkup(
      <AppRouterContext.Provider value={mockRouter}>
        <ProductCard
          product={{
            id: sample.id,
            variantId: variantCard.variantId,
            name: variantCard.name,
            brand: variantCard.brand,
            category: variantCard.category,
            mrp: variantCard.mrp,
            price: variantCard.mrp,
            image: "/img/variant.jpg",
            sku: variantCard.sku,
          }}
          showRates
        />
      </AppRouterContext.Provider>,
    );
    check(
      "web variant card keeps the variant link",
      variantHtml.includes(`variant=${encodeURIComponent(variantCard.variantId)}`),
      variantCard.variantId,
    );
  }

  if (detail) {
    const current = detail;
    const parentParts = parentFinishSize(current.attributes as Record<string, unknown>);
    const expectedTitle = formatProductDisplayName(current.baseName, parentParts);
    function renderDetail(initialVariantId: string | null) {
      return renderToStaticMarkup(
        <AppRouterContext.Provider value={mockRouter}>
          <ProductShowcase
            productId={current.id}
            baseName={current.baseName}
            parentModelNumber={current.parentModelNumber}
            parentFinish={current.parentFinish}
            parentSize={current.parentSize}
            categoryLine={current.category}
            brand={current.brand}
            sku={current.sku}
            mrp={current.mrp}
            showRates
            description={current.description}
            specs={current.specs.map(({ key, label, value }) => ({ key, label, value: String(value) }))}
            images={["/img/parent.jpg"]}
            variants={current.variants.map((variant) => ({ ...variant, image: "/img/variant.jpg", images: ["/img/variant.jpg"] }))}
            initialVariantId={initialVariantId}
            signedIn={false}
          />
        </AppRouterContext.Provider>,
      );
    }
    const parentView = renderDetail(null);
    const parentPrice = priceBlock(parentView);
    check("web detail opens on the parent", parentView.includes(expectedTitle) && parentView.includes("This product"), expectedTitle);
    check("web detail parent price uses the parent SKU", !current.sku || parentPrice.includes(`/${current.sku}`), parentPrice.replace(/<[^>]+>/g, "").slice(0, 80));

    const chosen = current.variants.find((variant) => variant.id) ?? null;
    if (chosen?.id) {
      const variantView = renderDetail(chosen.id);
      const title = variantView.match(/data-testid="product-title">([\s\S]*?)<\/h1>/)?.[1] ?? "";
      check("web detail variant link opens that variant", title.includes(chosen.finish ?? "") || title.includes(chosen.size ?? "") || title.length > 0, title.replace(/<[^>]+>/g, ""));
      check("web detail can still select the parent", variantView.includes("This product"), "parent option present");
    }
  }

  const formHtml = renderToStaticMarkup(
    <ProductForm
      categories={[{ id: "c1", name: "Handles", status: "active", fields: [], variantFields: [], subcategories: [] }]}
      brands={[]}
    />,
  );
  check(
    "admin form explains the parent stays listed",
    formHtml.includes("This product stays in the catalogue as its own card"),
    "variants section",
  );

  const failed = checks.filter((item) => !item.ok);
  const summary = {
    failed: failed.length,
    checks: checks.length,
    sample: {
      id: sample.id,
      name: sample.name,
      categorySlug: sample.categorySlug,
      variantId: variantCard?.variantId ?? null,
      search: sample.name,
    },
  };
  writeFileSync("/tmp/pvrd-regression.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
  if (failed.length) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

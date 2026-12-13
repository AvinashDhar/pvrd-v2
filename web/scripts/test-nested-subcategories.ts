/**
 * Nested subcategory parent resolution + public tree shape.
 * Run: npx tsx scripts/test-nested-subcategories.ts
 */
import assert from "node:assert/strict";
import { loadEnvLocal } from "../lib/db/load-env";

loadEnvLocal();

const marker = `__NESTTEST_${Date.now()}`;

async function main() {
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../lib/db");
  const { categories, newId, subcategories } = await import("../lib/db/schema");
  const { resolveSubcategoryParent } = await import("../lib/actions/subcategories");
  const { publicCategories } = await import("../lib/catalogue");

  const categoryId = newId();
  const rootId = newId();
  const childId = newId();
  const grandId = newId();

  await db.insert(categories).values({
    id: categoryId,
    name: `${marker} Door Fittings`,
    slug: `nest-door-${Date.now()}`,
    status: "active",
    fieldSchema: { schemaVersion: 1, fields: [] },
    variantSchema: [],
  });

  await db.insert(subcategories).values([
    {
      id: rootId,
      categoryId,
      parentId: null,
      name: `${marker} Door Accessories`,
      slug: "door-accessories",
      status: "active",
      sortOrder: 0,
      fieldSchema: { schemaVersion: 1, fields: [] },
      variantSchema: [],
    },
    {
      id: childId,
      categoryId,
      parentId: rootId,
      name: `${marker} Door Eye`,
      slug: "door-eye",
      status: "active",
      sortOrder: 0,
      fieldSchema: { schemaVersion: 1, fields: [] },
      variantSchema: [],
    },
    {
      id: grandId,
      categoryId,
      parentId: childId,
      name: `${marker} Premium Eye`,
      slug: "premium-eye",
      status: "active",
      sortOrder: 0,
      fieldSchema: { schemaVersion: 1, fields: [] },
      variantSchema: [],
    },
  ]);

  try {
    const okParent = await resolveSubcategoryParent(categoryId, rootId);
    assert.equal(okParent.ok, true);

    const self = await resolveSubcategoryParent(categoryId, rootId, rootId);
    assert.equal(self.ok, false);

    const cycle = await resolveSubcategoryParent(categoryId, grandId, rootId);
    assert.equal(cycle.ok, false);

    const tree = await publicCategories();
    const cat = tree.find((item) => item.id === categoryId);
    assert.ok(cat, "category present in public tree");
    const top = cat!.subcategories[0];
    assert.ok(top, "top subcategory present");
    assert.equal(cat!.subcategories.length, 1);
    assert.equal(top.id, rootId);
    assert.equal(top.children.length, 1);
    assert.equal(top.children[0]?.id, childId);
    assert.equal(top.children[0]?.children[0]?.id, grandId);
    assert.equal(cat!.allSubcategories.length, 3);
    console.log("ok nested parent validation + public tree");
  } finally {
    await db.delete(subcategories).where(eq(subcategories.categoryId, categoryId));
    await db.delete(categories).where(eq(categories.id, categoryId));
  }
}

main()
  .then(() => {
    console.log("\nnested subcategory checks passed");
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

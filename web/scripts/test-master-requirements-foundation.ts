/**
 * Regression checks for master-requirements foundation (no DB writes unless --live).
 * Run: npx tsx scripts/test-master-requirements-foundation.ts
 * Live DB smoke (read-only): npx tsx scripts/test-master-requirements-foundation.ts --live
 */
import assert from "node:assert/strict";
import { parseAttributesList } from "../lib/catalogue/attributes";
import {
  discountPercentAgainstMrp,
  discountedPrice,
  isLoyaltyEligible,
  resolveSellingPrice,
  roundRupee,
} from "../lib/pricing";
import {
  generateCarpenterCode,
  maxRedeemable,
  referralPoints,
  returnDeduction,
  PROTECTED_POINTS,
} from "../lib/loyalty/rules";

let failed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

check("attributes split on comma+space", () => {
  assert.deepEqual(parseAttributesList("Mortise handle, Door lock, Interlock, lock, automatic lock"), [
    "Mortise handle",
    "Door lock",
    "Interlock",
    "lock",
    "automatic lock",
  ]);
});

check("attributes ignore empty and duplicates", () => {
  assert.deepEqual(parseAttributesList("A,  , a, B, B"), ["A", "B"]);
});

check("attributes strip simple html", () => {
  assert.deepEqual(parseAttributesList("<b>Mortise handle, Door lock</b>"), ["Mortise handle", "Door lock"]);
});

check("rupee rounding", () => {
  assert.equal(roundRupee(997.4), 997);
  assert.equal(roundRupee(997.5), 998);
  assert.equal(roundRupee(997.8), 998);
});

check("discounted price rounds", () => {
  assert.equal(discountedPrice(1000, 10), 900);
  assert.equal(discountedPrice(997.4, 0), 997);
});

check("guest/consumer resolve to consumer price", () => {
  const product = { mrp: 220, price: 106, contractorPrice: 120, consumerPrice: 199 };
  assert.equal(resolveSellingPrice(product, "guest"), 199);
  assert.equal(resolveSellingPrice(product, "consumer"), 199);
  assert.equal(resolveSellingPrice(product, "retailer"), 106);
  assert.equal(resolveSellingPrice(product, "contractor"), 120);
});

check("consumer/contractor price fallbacks", () => {
  const product = { mrp: 220, price: 106 };
  assert.equal(resolveSellingPrice(product, "guest"), 220);
  assert.equal(resolveSellingPrice(product, "contractor"), 106);
});

check("discount percent vs mrp", () => {
  assert.equal(discountPercentAgainstMrp(220, 199), 10);
  assert.equal(discountPercentAgainstMrp(220, 220), 0);
});

check("loyalty eligibility vs trade", () => {
  assert.equal(isLoyaltyEligible(106, 106), true);
  assert.equal(isLoyaltyEligible(105, 106), false);
});

check("return deduction 1.5x", () => {
  assert.equal(returnDeduction(100), 150);
  assert.equal(returnDeduction(1000), 1500);
});

check("referral 60%", () => {
  assert.equal(referralPoints(1000), 600);
});

check("protected redeemable floor", () => {
  assert.equal(maxRedeemable(10_000), 0);
  assert.equal(maxRedeemable(20_000), 10_000);
  assert.equal(PROTECTED_POINTS, 10_000);
});

check("carpenter code generation", () => {
  assert.equal(generateCarpenterCode("Ritesh Kumar", "9876543210"), "RITE3210");
});

async function liveSmoke() {
  const { loadEnvLocal } = await import("../lib/db/load-env");
  loadEnvLocal();
  const mysql = await import("mysql2/promise");
  const connection = await mysql.createConnection(process.env.DATABASE_URL!);
  const q = async (sql: string) => {
    const [rows] = await connection.query(sql);
    return rows as { c: number }[];
  };
  const productCount = Number((await q("SELECT COUNT(*) AS c FROM products"))[0]?.c ?? 0);
  const linkCount = Number((await q("SELECT COUNT(*) AS c FROM product_categories WHERE is_primary = 1"))[0]?.c ?? 0);
  const orphanCount = Number(
    (await q("SELECT COUNT(*) AS c FROM product_categories pc LEFT JOIN products p ON p.id = pc.product_id WHERE p.id IS NULL"))[0]
      ?.c ?? 0,
  );
  assert.equal(productCount, linkCount, "every product should have a primary category link");
  assert.equal(orphanCount, 0, "no orphan product_categories");
  const nullPrices = Number(
    (await q("SELECT COUNT(*) AS c FROM products WHERE consumer_price IS NULL OR contractor_price IS NULL"))[0]?.c ?? -1,
  );
  assert.equal(nullPrices, 0);
  console.log(`ok  live backfill products=${productCount} primary_links=${linkCount}`);
  await connection.end();
}

(async () => {
  if (process.argv.includes("--live")) {
    try {
      await liveSmoke();
    } catch (error) {
      failed += 1;
      console.error("FAIL live smoke");
      console.error(error);
    }
  }
  if (failed) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log("\nall foundation checks passed");
})();

/**
 * Backfill product_categories primary rows from products.category_id.
 * Run: npx tsx scripts/backfill-primary-categories.ts
 */
import { loadEnvLocal } from "../lib/db/load-env";

async function main() {
  loadEnvLocal();
  const mysql = await import("mysql2/promise");
  const connection = await mysql.createConnection(process.env.DATABASE_URL!);
  const [result] = await connection.query(`
    INSERT INTO product_categories (product_id, category_id, subcategory_id, is_primary)
    SELECT p.id, p.category_id, p.subcategory_id, 1
    FROM products p
    LEFT JOIN product_categories pc
      ON pc.product_id = p.id AND pc.is_primary = 1
    WHERE pc.product_id IS NULL
      AND p.category_id IS NOT NULL
  `);
  const info = result as { affectedRows?: number };
  console.log(`ok inserted ${info.affectedRows ?? 0} primary category links`);

  const [counts] = await connection.query(`
    SELECT
      (SELECT COUNT(*) FROM products) AS products,
      (SELECT COUNT(*) FROM product_categories WHERE is_primary = 1) AS primary_links
  `);
  console.log(counts);
  await connection.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

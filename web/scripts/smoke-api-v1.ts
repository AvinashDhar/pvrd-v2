/**
 * Read-only HTTP smoke against a running Next server.
 * Usage: npx tsx scripts/smoke-api-v1.ts [baseUrl]
 */
const base = (process.argv[2] || "http://127.0.0.1:3010").replace(/\/$/, "");

type Check = { name: string; ok: boolean; detail?: string };

async function get(path: string) {
  const response = await fetch(`${base}${path}`, { headers: { Accept: "application/json" } });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 200);
  }
  return { status: response.status, json };
}

function hasArrayData(json: unknown) {
  return Boolean(json && typeof json === "object" && Array.isArray((json as { data?: unknown }).data));
}

(async () => {
  const checks: Check[] = [];
  const record = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });

  try {
    const categories = await get("/api/v1/categories");
    record("GET /api/v1/categories", categories.status === 200 && hasArrayData(categories.json), `status=${categories.status}`);

    const brands = await get("/api/v1/brands");
    record("GET /api/v1/brands", brands.status === 200 && hasArrayData(brands.json), `status=${brands.status}`);

    const products = await get("/api/v1/products?limit=8");
    const productBody = products.json as { data?: { id: string; mrp?: number; price?: number; discountPercent?: number }[]; total?: number };
    record(
      "GET /api/v1/products",
      products.status === 200 && hasArrayData(products.json) && typeof productBody.total === "number",
      `status=${products.status} total=${productBody.total} items=${productBody.data?.length}`,
    );

    const first = productBody.data?.[0];
    if (first?.id) {
      record("guest product includes selling price", typeof first.price === "number" && typeof first.mrp === "number");
      const detail = await get(`/api/v1/products/${first.id}`);
      const detailBody = detail.json as { data?: { id?: string; variants?: unknown[] }; trade?: boolean };
      record(
        "GET /api/v1/products/:id",
        detail.status === 200 && detailBody.data?.id === first.id,
        `status=${detail.status}`,
      );
    } else {
      record("guest product includes selling price", false, "no products returned");
      record("GET /api/v1/products/:id", false, "skipped");
    }

    const liked = await get("/api/v1/products/most-liked?limit=5");
    record("GET /api/v1/products/most-liked", liked.status === 200 && hasArrayData(liked.json), `status=${liked.status}`);

    const fav = await get("/api/v1/favourites");
    record("GET /api/v1/favourites requires auth", fav.status === 401, `status=${fav.status}`);

    const banners = await get("/api/v1/banners");
    record("GET /api/v1/banners", banners.status === 200 && hasArrayData(banners.json), `status=${banners.status}`);

    const catalogues = await get("/api/v1/catalogues");
    record("GET /api/v1/catalogues", catalogues.status === 200 && hasArrayData(catalogues.json), `status=${catalogues.status}`);
  } catch (error) {
    record("server reachable", false, error instanceof Error ? error.message : String(error));
  }

  let failed = 0;
  for (const check of checks) {
    console.log(`${check.ok ? "ok " : "FAIL"} ${check.name}${check.detail ? ` — ${check.detail}` : ""}`);
    if (!check.ok) failed += 1;
  }
  if (failed) {
    console.error(`\n${failed} smoke check(s) failed against ${base}`);
    process.exit(1);
  }
  console.log(`\nall API smoke checks passed against ${base}`);
})();

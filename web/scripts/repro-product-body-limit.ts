/**
 * Reproduce product/variant Server Action body-size failures over HTTP.
 *
 * Does not require admin login — Next enforces bodySizeLimit while parsing the
 * action body, before the action (and auth) run.
 *
 * Usage:
 *   npx tsx scripts/repro-product-body-limit.ts
 *   npx tsx scripts/repro-product-body-limit.ts --base http://127.0.0.1:3010
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const base = (() => {
  const flag = process.argv.indexOf("--base");
  if (flag >= 0 && process.argv[flag + 1]) return process.argv[flag + 1].replace(/\/$/, "");
  return "http://127.0.0.1:3010";
})();

function jpegOfSize(bytes: number) {
  const hdr = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
    0x00,
  ]);
  const tail = Buffer.from([0xff, 0xd9]);
  const mid = Buffer.alloc(Math.max(0, bytes - hdr.length - tail.length), 0);
  return Buffer.concat([hdr, mid, tail]);
}

function saveProductActionId() {
  const manifestPath = resolve(process.cwd(), ".next/dev/server/server-reference-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    node?: Record<string, { exportedName?: string; filename?: string }>;
  };
  for (const [id, meta] of Object.entries(manifest.node ?? {})) {
    if (meta.exportedName === "saveProduct" && meta.filename?.includes("products")) return id;
  }
  throw new Error("Could not resolve saveProduct action id from server-reference-manifest.json");
}

async function postMultipart(
  label: string,
  actionId: string,
  files: { name: string; bytes: number; field: string }[],
) {
  const boundary = "----pvrdRepro" + Date.now();
  const chunks: Buffer[] = [];
  const push = (s: string | Buffer) => chunks.push(typeof s === "string" ? Buffer.from(s) : s);

  for (const file of files) {
    push(`--${boundary}\r\n`);
    push(`Content-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\n`);
    push(`Content-Type: image/jpeg\r\n\r\n`);
    push(jpegOfSize(file.bytes));
    push(`\r\n`);
  }
  push(`--${boundary}\r\n`);
  push(`Content-Disposition: form-data; name="name"\r\n\r\n`);
  push(`Repro product\r\n`);
  push(`--${boundary}--\r\n`);

  const body = Buffer.concat(chunks);
  const started = Date.now();
  const response = await fetch(`${base}/admin/products/new`, {
    method: "POST",
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      "next-action": actionId,
      "next-router-state-tree": "%5B%22%22%2C%7B%7D%2Cnull%2Cnull%5D",
    },
    body,
  });
  const text = await response.text();
  const snippet = text.replace(/\s+/g, " ").slice(0, 280);
  const exceeded = /Body exceeded/i.test(text);
  console.log(
    `${label}  status=${response.status}  bytes=${body.length}  ${Date.now() - started}ms  exceeded=${exceeded}  body="${snippet}"`,
  );
  return { status: response.status, body: text, bytes: body.length, exceeded };
}

async function main() {
  const nextConfig = readFileSync(resolve(process.cwd(), "next.config.mjs"), "utf8");
  const limitMatch = nextConfig.match(/bodySizeLimit:\s*"([^"]+)"/);
  console.log(`base=${base}`);
  console.log(`configured bodySizeLimit=${limitMatch?.[1] ?? "(missing)"}`);

  // Warm the route so Turbopack has compiled the page.
  await fetch(`${base}/admin/products/new`).catch(() => null);

  const mb = (n: number) => Math.round(n * 1024 * 1024);

  const actionId = saveProductActionId();
  console.log(`saveProduct action id=${actionId}`);

  console.log("\n=== Payload scenarios (product + 3–4 variant images) ===");
  await postMultipart("small_4x1mb", actionId, [
    { name: "p.jpg", bytes: mb(1), field: "images" },
    { name: "v1.jpg", bytes: mb(1), field: "variantImage_0" },
    { name: "v2.jpg", bytes: mb(1), field: "variantImage_1" },
    { name: "v3.jpg", bytes: mb(1), field: "variantImage_2" },
  ]);

  await postMultipart("typical_1x3mb_plus_4x3mb", actionId, [
    { name: "p.jpg", bytes: mb(3), field: "images" },
    { name: "v1.jpg", bytes: mb(3), field: "variantImage_0" },
    { name: "v2.jpg", bytes: mb(3), field: "variantImage_1" },
    { name: "v3.jpg", bytes: mb(3), field: "variantImage_2" },
    { name: "v4.jpg", bytes: mb(3), field: "variantImage_3" },
  ]);

  await postMultipart("near_hostinger_guess_1x4_plus_3x3", actionId, [
    { name: "p.jpg", bytes: mb(4), field: "images" },
    { name: "v1.jpg", bytes: mb(3), field: "variantImage_0" },
    { name: "v2.jpg", bytes: mb(3), field: "variantImage_1" },
    { name: "v3.jpg", bytes: mb(3), field: "variantImage_2" },
  ]);

  await postMultipart("max_per_file_1product_4variants_5mb", actionId, [
    { name: "p.jpg", bytes: mb(5), field: "images" },
    { name: "v1.jpg", bytes: mb(5), field: "variantImage_0" },
    { name: "v2.jpg", bytes: mb(5), field: "variantImage_1" },
    { name: "v3.jpg", bytes: mb(5), field: "variantImage_2" },
    { name: "v4.jpg", bytes: mb(5), field: "variantImage_3" },
  ]);

  await postMultipart("over_50mb_ceiling", actionId, [
    { name: "p1.jpg", bytes: mb(5), field: "images" },
    { name: "p2.jpg", bytes: mb(5), field: "images" },
    { name: "p3.jpg", bytes: mb(5), field: "images" },
    { name: "v1.jpg", bytes: mb(5), field: "variantImage_0" },
    { name: "v2.jpg", bytes: mb(5), field: "variantImage_1" },
    { name: "v3.jpg", bytes: mb(5), field: "variantImage_2" },
    { name: "v4.jpg", bytes: mb(5), field: "variantImage_3" },
    { name: "v5.jpg", bytes: mb(5), field: "variantImage_4" },
    { name: "v6.jpg", bytes: mb(5), field: "variantImage_5" },
    { name: "v7.jpg", bytes: mb(5), field: "variantImage_6" },
    { name: "extra.jpg", bytes: mb(5), field: "images" },
  ]);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import Link from "next/link";
import { notFound } from "next/navigation";
import { NotifyForm } from "@/components/admin/notify-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/status-badge";
import { MediaImage } from "@/components/catalogue/media-image";
import { ConfirmForm } from "@/components/admin/confirm-form";
import { deleteProduct, setProductOutOfStock, setProductStatus } from "@/lib/actions/products";
import { getProduct } from "@/lib/catalogue/queries";
import { fallbackImage } from "@/lib/media";
import { formatINR } from "@/lib/format";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" render={<Link href="/admin/products" />}>All products</Button>
        <Button render={<Link href={`/admin/products/${product.id}/edit`} />}>Edit product</Button>
        <NotifyForm action={setProductStatus}>
          <input type="hidden" name="id" value={product.id} />
          <input type="hidden" name="status" value={product.status === "hidden" ? "active" : "hidden"} />
          <Button type="submit" variant="outline">{product.status === "hidden" ? "Restore" : "Hide"}</Button>
        </NotifyForm>
        <NotifyForm action={setProductOutOfStock}>
          <input type="hidden" name="id" value={product.id} />
          <input type="hidden" name="outOfStock" value={product.outOfStock ? "0" : "1"} />
          <Button type="submit" variant="outline">{product.outOfStock ? "Mark in stock" : "Mark out of stock"}</Button>
        </NotifyForm>
        <ConfirmForm action={deleteProduct} message="Permanently delete this product and its images? This cannot be undone.">
          <input type="hidden" name="id" value={product.id} />
          <Button type="submit" variant="destructive">Delete</Button>
        </ConfirmForm>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_1.15fr]">
        <div className="pvrd-card overflow-hidden">
          <MediaImage src={product.image || fallbackImage} alt={product.name} className="aspect-[4/3]" sizes="40vw" />
        </div>
        <div className="pvrd-card space-y-3 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl font-semibold">{product.name}</h2>
              <p className="text-sm text-muted-foreground">{product.sku || "No SKU"} · {product.brandName || "No brand"}</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <StatusBadge value={product.status} />
              {product.outOfStock ? (
                <span className="rounded-full bg-[#3d4f63] px-2.5 py-1 text-xs font-semibold tracking-wide text-white uppercase">
                  Out of stock
                </span>
              ) : null}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{product.description}</p>
          {product.attributesText ? (
            <div>
              <p className="text-xs text-muted-foreground">Attributes (search only)</p>
              <p className="whitespace-pre-wrap text-sm font-medium">{product.attributesText}</p>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Category", product.categoryName],
              ["Subcategory", product.subcategoryName || "—"],
              ["MRP", formatINR(product.mrp)],
              ["Trade price", formatINR(product.price)],
              ["Contractor discount", product.contractorDiscount ? `${product.contractorDiscount}%` : "—"],
              ["Consumer discount", product.consumerDiscount ? `${product.consumerDiscount}%` : "—"],
              ["Points", String(product.points ?? 0)],
              ["Stock", product.outOfStock ? "Out of stock" : "In stock"],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="font-medium">{value}</p>
              </div>
            ))}
          </div>
          {Object.entries(product.attributes).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {Object.entries(product.attributes).map(([key, value]) => (
                <span key={key} className="rounded-full bg-muted px-2.5 py-1 text-xs">{key}: {value}</span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {product.variants.length > 0 ? (
        <div className="pvrd-card overflow-x-auto">
          <p className="px-4 pt-4 text-sm text-muted-foreground">
            The catalogue lists this product and each variant below as separate cards.
          </p>
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                {["Variant", "SKU", "Finish", "Size", "MRP", "Trade", "Contractor", "Consumer", "Points"].map((column) => (
                  <th key={column} className="px-4 py-3 font-medium">{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {product.variants.map((variant) => {
                const stored = (variant.attributes ?? {}) as Record<string, unknown>;
                const text = (key: string) => (stored[key] == null || stored[key] === "" ? "—" : String(stored[key]));
                const moneyText = (raw: string | null | undefined) => (raw ? formatINR(raw) : "—");
                const hiddenAttrKeys = new Set([
                  "sku",
                  "productCode",
                  "mrp",
                  "price",
                  "contractorPrice",
                  "consumerPrice",
                  "contractorDiscount",
                  "consumerDiscount",
                  "points",
                  "description",
                  "uploadPhoto",
                ]);
                const extraSpecs = Object.entries(stored)
                  .filter(([key, value]) => !key.startsWith("_") && !hiddenAttrKeys.has(key) && value != null && String(value).trim() !== "")
                  .map(([key, value]) => `${key}: ${String(value).trim()}`);
                return (
                  <tr key={variant.id} className="pvrd-row">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {variant.imageUrl ? (
                          <div className="relative shrink-0">
                            <img src={variant.imageUrl} alt="" className="h-9 w-9 rounded-md border border-border object-cover" />
                            {(variant.images?.length ?? 0) > 1 ? (
                              <span className="absolute -right-1.5 -bottom-1.5 rounded-full bg-primary px-1 text-[10px] font-semibold text-white">
                                {variant.images.length}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="min-w-0">
                          <p className="font-medium">{variant.name}</p>
                          {extraSpecs.length > 0 ? (
                            <p className="line-clamp-1 text-xs text-muted-foreground">{extraSpecs.join(" · ")}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{text("sku")}</td>
                    <td className="px-4 py-3">{variant.finish || "—"}</td>
                    <td className="px-4 py-3">{variant.size || "—"}</td>
                    <td className="px-4 py-3">{moneyText(typeof stored.mrp === "string" ? stored.mrp : null)}</td>
                    <td className="px-4 py-3">{moneyText(variant.price)}</td>
                    <td className="px-4 py-3">{moneyText(typeof stored.contractorPrice === "string" ? stored.contractorPrice : null)}</td>
                    <td className="px-4 py-3">{moneyText(typeof stored.consumerPrice === "string" ? stored.consumerPrice : null)}</td>
                    <td className="px-4 py-3">{text("points")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { priceLists } from "@/lib/db/schema";
import { PriceListUploadForm } from "@/components/admin/price-list-upload-form";

export default async function AdminPriceListsPage() {
  const rows = await db.select().from(priceLists).orderBy(desc(priceLists.createdAt)).limit(20);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-xl font-semibold">Price lists</h1>
        <p className="text-sm text-muted-foreground">
          Upload the latest price list for Admin visibility in the mobile app. Ordinary customers never see this.
        </p>
      </div>
      <PriceListUploadForm />
      <div className="pvrd-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Uploaded</th>
              <th className="px-4 py-3 font-medium">File</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                  No price lists uploaded yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-medium">{row.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.createdAt?.toISOString?.().slice(0, 10) ?? "—"}</td>
                  <td className="px-4 py-3">
                    <a href={row.fileUrl} className="text-primary hover:underline" target="_blank" rel="noreferrer">
                      Open
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

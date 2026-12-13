"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uploadPriceList } from "@/lib/actions/price-lists";
import type { ActionNotice } from "@/lib/forms";

export function PriceListUploadForm() {
  const [state, action, pending] = useActionState(uploadPriceList, null as ActionNotice | null);

  return (
    <form action={action} className="pvrd-card space-y-3 p-4 sm:p-5" encType="multipart/form-data">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Title</span>
          <Input name="title" required placeholder="March 2026 price list" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">File</span>
          <Input name="file" type="file" required accept=".pdf,.xlsx,.xls,.csv,image/*" />
        </label>
      </div>
      {state?.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state?.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload price list"}
      </Button>
    </form>
  );
}

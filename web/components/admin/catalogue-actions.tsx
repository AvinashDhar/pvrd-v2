"use client";

import { useActionState, useEffect } from "react";
import { showNotice } from "@/components/admin/notice-toast";
import { Button } from "@/components/ui/button";
import { generateCatalogue, type CatalogueActionState } from "@/lib/actions/catalogues";
import { cataloguePdfHref } from "@/lib/catalogues/links";

export function CatalogueActions({
  categoryId,
  name,
  activeProducts,
  hasPdf,
  generatedAt,
}: {
  categoryId: string;
  name: string;
  activeProducts: number;
  hasPdf: boolean;
  generatedAt: Date | null;
}) {
  const [state, action, pending] = useActionState(generateCatalogue, null as CatalogueActionState);

  useEffect(() => {
    if (!state) return;
    if ("ok" in state && state.ok) showNotice("success", `${name} catalogue is ready.`);
    if ("error" in state && state.error) showNotice("error", state.error);
  }, [state, name]);

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <form action={action}>
          <input type="hidden" name="categoryId" value={categoryId} />
          <Button type="submit" size="sm" disabled={pending || activeProducts === 0}>
            {pending ? "Generating…" : hasPdf ? "Regenerate" : "Generate"}
          </Button>
        </form>
        {hasPdf ? (
          <>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={cataloguePdfHref(categoryId, generatedAt, true)} target="_blank" rel="noreferrer" />}
            >
              Preview
            </Button>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={cataloguePdfHref(categoryId, generatedAt)} />}
            >
              Download
            </Button>
          </>
        ) : null}
      </div>
      {activeProducts === 0 ? (
        <p className="text-xs text-muted-foreground">Add an active product before generating.</p>
      ) : null}
      {state && "error" in state ? (
        <p role="alert" className="max-w-xs text-xs text-destructive sm:text-right">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

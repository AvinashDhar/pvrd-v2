"use client";

import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { showNotice } from "@/components/admin/notice-toast";
import { toggleShowRates } from "@/lib/actions/settings";

export function RatesToggle({ initialShowRates }: { initialShowRates: boolean }) {
  const [showRates, setShowRates] = useState(initialShowRates);
  const [pending, startTransition] = useTransition();

  function onCheckedChange(checked: boolean) {
    const previous = showRates;
    setShowRates(checked);
    startTransition(async () => {
      const result = await toggleShowRates(checked);
      if (!result.ok) {
        setShowRates(previous);
        showNotice("error", result.error);
        return;
      }
      setShowRates(result.showRates);
      showNotice(
        "success",
        result.showRates ? "Product rates are now visible on the catalogue." : "Product rates are now hidden on the catalogue.",
      );
    });
  }

  return (
    <div className="pvrd-card flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <p className="font-heading text-sm font-semibold text-primary">
          Show product rates on catalogue: {showRates ? "On" : "Off"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {showRates
            ? "MRP is shown on all public product pages. Discounted rates appear only in the quotation cart."
            : "All product rates are hidden on the public catalogue and cart. Admin views still show all rates."}
        </p>
      </div>
      <label className="flex shrink-0 cursor-pointer items-center gap-2.5 text-sm font-medium">
        <span className="text-xs text-muted-foreground">{pending ? "Updating…" : showRates ? "Rates On" : "Rates Off"}</span>
        <Switch
          checked={showRates}
          disabled={pending}
          onCheckedChange={onCheckedChange}
          aria-label="Toggle product rates visibility"
        />
      </label>
    </div>
  );
}

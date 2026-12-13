"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Share/copy helpers for order summaries.
 * WhatsApp Business API / paid deep-link providers are deferred — copy works offline;
 * optional wa.me open is a plain URL scheme (no third-party SDK).
 */
export function OrderSummaryPanel({ summary, customerMobile }: { summary: string; customerMobile?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const digits = (customerMobile ?? "").replace(/\D/g, "").slice(-10);
  const waHref = digits.length === 10 ? `https://wa.me/91${digits}?text=${encodeURIComponent(summary)}` : null;

  return (
    <div className="pvrd-card space-y-3 p-4 sm:p-5">
      <h2 className="font-heading text-base font-semibold">Order summary</h2>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-xs leading-5">{summary}</pre>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy summary"}
        </Button>
        {waHref ? (
          <Button type="button" variant="outline" size="sm" nativeButton={false} render={<a href={waHref} target="_blank" rel="noreferrer" />}>
            Open WhatsApp link
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Highlighted deferral: WhatsApp Business API / official template messaging is not integrated. Copy or the
        public wa.me link is available until that provider is connected.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { productAppDeepLink, productWebUrl } from "@/lib/product-links";

export function ShareProductButton({
  productId,
  name,
  className,
}: {
  productId: string;
  name: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const webUrl =
    typeof window !== "undefined" ? productWebUrl(productId, window.location.origin) : productWebUrl(productId);
  const message = `${name}\n${webUrl}`;

  async function share() {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: name,
          text: name,
          url: webUrl,
        });
        return;
      }
    } catch {
      // User cancelled or share unavailable — fall through to clipboard / WhatsApp.
    }

    try {
      await navigator.clipboard.writeText(`${message}\n${productAppDeepLink(productId)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" className={className} onClick={() => void share()}>
      <Share2 data-icon="inline-start" />
      {copied ? "Link copied" : "Share"}
    </Button>
  );
}

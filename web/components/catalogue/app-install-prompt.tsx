"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appInstallLinks, productAppDeepLink } from "@/lib/product-links";

const STORAGE_KEY = "pvrd_app_install_dismissed";

export function AppInstallPrompt({ productId, productName }: { productId: string; productName: string }) {
  const [visible, setVisible] = useState(false);
  const links = appInstallLinks();

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") return;
    } catch {
      // ignore storage errors
    }
    setVisible(true);
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  }

  if (!visible) return null;

  const deepLink = productAppDeepLink(productId);
  const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
  const storeUrl = isAndroid ? links.android : links.ios;

  return (
    <div
      className="mt-4 flex flex-col gap-3 rounded-xl border border-[#003c6c]/15 bg-[#001F3D] px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between"
      role="region"
      aria-label="Install the OM PVRD app"
    >
      <div className="min-w-0">
        <p className="font-heading text-sm font-semibold">Get the OM PVRD app</p>
        <p className="mt-0.5 text-xs text-white/75">
          Open “{productName}” in the app for a faster catalogue experience.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          className="h-9 bg-lime px-3 text-primary hover:bg-[#8bb52e]"
          nativeButton={false}
          render={<a href={deepLink} />}
        >
          Open in app
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 border-white/25 bg-white/10 px-3 text-white hover:bg-white/20 hover:text-white"
          nativeButton={false}
          render={<a href={storeUrl} target="_blank" rel="noreferrer" />}
        >
          Install App
        </Button>
        <button
          type="button"
          aria-label="Dismiss app install prompt"
          onClick={dismiss}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

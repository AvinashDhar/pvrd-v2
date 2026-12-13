"use client";

import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

export function FavouriteButton({
  productId,
  variantId,
  initial = false,
  signedIn,
  className,
}: {
  productId: string;
  variantId?: string | null;
  initial?: boolean;
  signedIn: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, startTransition] = useTransition();

  function toggle(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!signedIn) {
      router.push(`/login?returnTo=${encodeURIComponent(`/products/${productId}`)}`);
      return;
    }
    startTransition(async () => {
      const previous = on;
      setOn(!previous);
      try {
        const response = await fetch("/api/v1/favourites", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ productId, variantId: variantId ?? null }),
        });
        if (response.status === 401) {
          setOn(previous);
          router.push(`/login?returnTo=${encodeURIComponent(`/products/${productId}`)}`);
          return;
        }
        const body = (await response.json().catch(() => null)) as { favourited?: boolean } | null;
        if (!response.ok || typeof body?.favourited !== "boolean") {
          setOn(previous);
          return;
        }
        setOn(body.favourited);
      } catch {
        setOn(previous);
      }
    });
  }

  return (
    <button
      type="button"
      aria-label={on ? "Remove from favourites" : "Add to favourites"}
      aria-pressed={on}
      disabled={pending}
      onClick={toggle}
      className={cn(
        "group/fav absolute right-2 bottom-2 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white/95 text-[#001F3D] shadow-sm transition-all duration-200 hover:scale-105 hover:bg-white active:scale-90",
        on && "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-50",
        className,
      )}
    >
      <Heart className={cn("h-4 w-4 transition-transform duration-200", on ? "scale-110 fill-current" : "scale-100")} />
    </button>
  );
}

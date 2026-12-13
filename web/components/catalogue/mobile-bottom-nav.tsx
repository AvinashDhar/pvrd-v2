"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Layers3, Package, Newspaper, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: Home, match: (path: string) => path === "/" },
  {
    href: "/categories",
    label: "Category",
    icon: Layers3,
    match: (path: string) => path.startsWith("/categories") || path.startsWith("/explore"),
  },
  { href: "/products", label: "Products", icon: Package, match: (path: string) => path.startsWith("/products") },
  {
    href: "/news",
    label: "News Feed",
    icon: Newspaper,
    match: (path: string) => path.startsWith("/news") || path.startsWith("/notifications"),
  },
  {
    href: "/quotations/bucket",
    label: "Cart",
    icon: ShoppingBag,
    match: (path: string) => path.startsWith("/quotations"),
  },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#003c6c]/10 bg-white/95 backdrop-blur-xl md:hidden"
    >
      <div className="safe-gutter mx-auto grid max-w-6xl grid-cols-5 gap-1 px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]">
        {tabs.map((tab) => {
          const active = tab.match(pathname);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1 text-[10px] font-semibold tracking-wide",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className={cn("size-5", active ? "text-primary" : "text-muted-foreground")} />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

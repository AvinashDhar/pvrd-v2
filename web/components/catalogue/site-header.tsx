"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  ChevronRight,
  FileText,
  Grid2X2,
  Heart,
  Info,
  LogOut,
  Menu,
  Package,
  Phone,
  Search,
  Share2,
  Shield,
  ShoppingBag,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { PvrdLogo } from "@/components/admin/logo";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CatalogueSearchField } from "@/components/catalogue/catalogue-search";
import { LogoutButton } from "@/components/catalogue/logout-button";
import { cn } from "@/lib/utils";

const desktopNav = [
  { href: "/categories", label: "Categories" },
  { href: "/products", label: "Products" },
  { href: "/brands", label: "Brands" },
  { href: "/catalogues", label: "Catalogues" },
];

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

function NotificationBell({ count }: { count: number }) {
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";
  return (
    <Link
      href="/notifications"
      aria-label={label}
      className="relative grid size-11 place-items-center rounded-xl border border-black/6 bg-white text-primary transition-colors hover:bg-secondary"
    >
      <Bell className="size-4" />
      {count > 0 ? (
        <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] leading-4 font-semibold text-primary">
          {count > 9 ? "9+" : count}
        </span>
      ) : null}
    </Link>
  );
}

type HeaderAccount = {
  name: string;
  photoUrl: string | null;
  email?: string | null;
  mobile?: string | null;
};

function AccountChip({
  account,
  onNavigate,
  className,
}: {
  account: HeaderAccount;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <Link
      href="/account"
      title={account.name}
      aria-label={`${account.name}, your account`}
      onClick={onNavigate}
      className={cn(
        "inline-flex h-11 min-w-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-semibold text-primary transition-colors hover:bg-muted",
        className,
      )}
    >
      <Avatar className="size-8 shrink-0 bg-lime text-primary ring-2 ring-[#003c6c]/10 after:hidden">
        {account.photoUrl ? <AvatarImage src={account.photoUrl} alt="" /> : null}
        <AvatarFallback className="bg-lime text-primary">
          <UserRound className="size-4" aria-hidden />
        </AvatarFallback>
      </Avatar>
      <span className="truncate">{account.name}</span>
    </Link>
  );
}

const menuIcons = {
  "/account": UserRound,
  "/contact": Phone,
  "/catalogues": BookOpen,
  "/account/orders": Package,
  "/account/loyalty": Star,
  "/notifications": Bell,
  "/about": Info,
  "/privacy": Shield,
  "/terms": FileText,
  "/favourites": Heart,
  "/categories": Grid2X2,
  "/products": ShoppingBag,
} as const;

function SearchField({ className }: { className?: string }) {
  return (
    <CatalogueSearchField
      label="Search the catalogue"
      className={cn("relative", className)}
      iconClassName="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      inputClassName="h-11 w-full rounded-full border border-[#003c6c]/12 bg-white pr-20 pl-10 text-base outline-none placeholder:text-muted-foreground focus:border-lime focus:ring-3 focus:ring-lime/30 md:h-10 md:pr-[4.5rem] md:text-sm"
      buttonClassName="absolute top-1/2 right-1 h-8 -translate-y-1/2 rounded-full px-2.5 text-sm font-semibold text-primary hover:bg-muted"
    />
  );
}

async function shareApp() {
  const url = typeof window !== "undefined" ? window.location.origin : "https://pvrd.in";
  const payload = { title: "OM PVRD", text: "Browse OM PVRD premium hardware fittings", url };
  try {
    if (navigator.share) {
      await navigator.share(payload);
      return;
    }
  } catch {
    // fall through to clipboard
  }
  try {
    await navigator.clipboard.writeText(url);
    window.alert("App link copied.");
  } catch {
    window.alert(url);
  }
}

export function SiteHeader({
  account = null,
  unreadCount = null,
}: {
  account?: HeaderAccount | null;
  unreadCount?: number | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState(false);
  const greeting = account ? `Hi, ${firstName(account.name)}` : null;

  const menuItems = useMemo(() => {
    const items = [
      { href: "/account", label: "My Profile", auth: true },
      { href: "/contact", label: "Contact Us" },
      { href: "/catalogues", label: "Download Catalogue" },
      { href: "/account/orders", label: "My Orders", auth: true },
      { href: "/account/loyalty", label: "My Loyalty Points", auth: true },
      { href: "/notifications", label: "Notifications", auth: true },
      { href: "/about", label: "About Us" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms & Conditions" },
      { href: "/favourites", label: "Favourites", auth: true },
      { href: "/categories", label: "Categories" },
      { href: "/products", label: "Products" },
    ] as const;
    return items.filter((item) => !("auth" in item && item.auth) || account);
  }, [account]);

  const storeUrl = process.env.NEXT_PUBLIC_APP_STORE_URL || process.env.NEXT_PUBLIC_PLAY_STORE_URL || "";

  return (
    <header className="z-20 border-b border-[#003c6c]/8 bg-white/85 backdrop-blur-xl">
      <div aria-hidden className="h-[env(safe-area-inset-top,0px)]" />
      <div className="safe-gutter mx-auto flex max-w-6xl items-center gap-3 py-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-11 place-items-center rounded-xl border border-black/6 bg-white text-foreground transition-colors hover:bg-secondary lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="size-4" />
        </button>

        {headerSearch ? (
          <div className="min-w-0 flex-1">
            <SearchField />
          </div>
        ) : (
          <>
            <Link href="/" className="min-w-0 shrink-0">
              <PvrdLogo inverted size={44} />
            </Link>
            {greeting ? (
              <p className="hidden min-w-0 truncate text-sm font-semibold text-primary sm:block md:text-base">{greeting}</p>
            ) : null}
            <nav className="hidden items-center gap-1 text-sm font-medium text-primary lg:flex">
              {desktopNav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-full px-3 py-1.5 transition-colors",
                      active ? "bg-secondary text-primary" : "hover:bg-muted hover:text-[#7FA82E]",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        <div className="ml-auto flex min-w-0 items-center justify-end gap-2">
          <SearchField className="hidden min-w-0 max-w-sm flex-1 md:block" />
          <button
            type="button"
            className="grid size-11 place-items-center rounded-xl border border-black/6 bg-white text-primary md:hidden"
            aria-label={headerSearch ? "Close search" : "Search"}
            onClick={() => setHeaderSearch((value) => !value)}
          >
            {headerSearch ? <X className="size-4" /> : <Search className="size-4" />}
          </button>
          {unreadCount !== null ? <NotificationBell count={unreadCount} /> : null}
          {account ? (
            <AccountChip account={account} className="hidden max-w-52 lg:inline-flex" />
          ) : (
            <>
              <Button render={<Link href="/login" />} variant="outline" className="hidden lg:inline-flex">
                Sign in
              </Button>
              <Button render={<Link href="/signup" />} className="hidden lg:inline-flex">
                Sign up
              </Button>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hidden size-11 place-items-center rounded-xl border border-black/6 bg-white text-foreground transition-colors hover:bg-secondary lg:grid"
            aria-label="Open menu"
          >
            <Menu className="size-4" />
          </button>
        </div>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="w-[min(320px,88%)] gap-0 border-r border-[#003c6c]/10 p-0 shadow-2xl"
          showCloseButton={false}
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SheetDescription className="sr-only">Browse account links and catalogue pages</SheetDescription>
          <div className="flex h-full min-h-0 flex-col bg-white pl-[env(safe-area-inset-left,0px)]">
            <div className="relative shrink-0 bg-primary text-primary-foreground">
              <div aria-hidden className="h-[env(safe-area-inset-top,0px)]" />
              <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-5">
                {account ? (
                  <Link
                    href="/account"
                    onClick={() => setOpen(false)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-lime/70"
                  >
                    <Avatar className="size-14 shrink-0 bg-lime text-primary ring-2 ring-white/25 after:hidden">
                      {account.photoUrl ? <AvatarImage src={account.photoUrl} alt="" /> : null}
                      <AvatarFallback className="bg-lime text-lg font-semibold text-primary">
                        {firstName(account.name).slice(0, 1).toUpperCase() || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold tracking-tight text-white">{account.name}</p>
                      <p className="mt-0.5 truncate text-sm text-white/70">
                        {account.email || account.mobile || "View profile"}
                      </p>
                    </div>
                  </Link>
                ) : (
                  <div className="min-w-0 flex-1 pt-1">
                    <PvrdLogo compact size={36} />
                    <p className="mt-3 text-base font-semibold text-white">Welcome</p>
                    <p className="mt-0.5 text-sm text-white/70">Sign in to sync favourites and orders</p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                  aria-label="Close menu"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-3">
              {menuItems.map((item) => {
                const Icon = menuIcons[item.href as keyof typeof menuIcons] ?? ChevronRight;
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors",
                      isActive ? "bg-secondary text-primary" : "text-primary hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
                  </Link>
                );
              })}
              <button
                type="button"
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-primary transition-colors hover:bg-muted"
                onClick={() => {
                  setOpen(false);
                  void shareApp();
                }}
              >
                <Share2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">Share App</span>
              </button>
              {storeUrl ? (
                <a
                  href={storeUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium text-primary transition-colors hover:bg-muted"
                >
                  <Star className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1">Rate Our App</span>
                </a>
              ) : null}
            </nav>

            <div className="shrink-0 border-t border-[#003c6c]/8 p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
              {account ? (
                <LogoutButton className="inline-flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-destructive transition-colors hover:bg-muted">
                  <LogOut className="size-4 shrink-0" aria-hidden />
                  Logout
                </LogoutButton>
              ) : (
                <div className="grid gap-2">
                  <Button render={<Link href="/login" onClick={() => setOpen(false)} />} variant="outline" className="w-full">
                    Sign in
                  </Button>
                  <Button render={<Link href="/signup" onClick={() => setOpen(false)} />} className="w-full">
                    Sign up
                  </Button>
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

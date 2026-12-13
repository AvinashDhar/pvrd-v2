import type { ReactNode } from "react";
import { CatalogueSearch } from "@/components/catalogue/catalogue-search";
import { MobileBottomNav } from "@/components/catalogue/mobile-bottom-nav";
import { SiteFooter } from "@/components/catalogue/site-footer";
import { SiteHeader } from "@/components/catalogue/site-header";
import { getUserSession } from "@/lib/auth/session";
import { getCompanySettings } from "@/lib/db/company";
import { unreadCount } from "@/lib/notifications/inbox";

export async function SiteShell({ children }: { children: ReactNode }) {
  const [account, settings] = await Promise.all([getUserSession(), getCompanySettings()]);
  const unread = account ? await unreadCount(account) : 0;
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <CatalogueSearch showRates={settings.showRates}>
        <div className="sticky top-0 z-30">
          <SiteHeader
            account={
              account
                ? {
                    name: account.name,
                    photoUrl: account.photoUrl,
                    email: account.email,
                    mobile: account.mobile,
                  }
                : null
            }
            unreadCount={account ? unread : null}
          />
        </div>
        <div className="flex-1 pb-20 md:pb-0">{children}</div>
      </CatalogueSearch>
      <SiteFooter />
      <MobileBottomNav />
    </div>
  );
}

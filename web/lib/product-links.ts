/** Public HTTPS product URL used for shares and OG previews. */
export function productWebPath(productId: string) {
  return `/products/${encodeURIComponent(productId)}`;
}

export function productWebUrl(productId: string, origin?: string | null) {
  const base = (origin || process.env.SITE_URL || "https://ompvrd.com").replace(/\/$/, "");
  return `${base}${productWebPath(productId)}`;
}

/** Custom-scheme deep link that opens the Expo app product screen when installed. */
export function productAppDeepLink(productId: string) {
  return `ompvrd://product/${encodeURIComponent(productId)}`;
}

export function appInstallLinks() {
  return {
    ios: process.env.NEXT_PUBLIC_IOS_APP_URL?.trim() || "https://apps.apple.com/app/om-pvrd",
    android: process.env.NEXT_PUBLIC_ANDROID_APP_URL?.trim() || "https://play.google.com/store/apps/details?id=com.ompvrd.catalogue",
  };
}

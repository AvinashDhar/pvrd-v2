import { adminFromMobileToken } from "@/lib/auth/admin-mobile";
import { getAdminSession } from "@/lib/auth/session";

/** Sent by the mobile app when an admin OTP session is active. Kept off Authorization so the customer bearer still identifies the account. */
export const ADMIN_AUTHORIZATION_HEADER = "x-admin-authorization";

export type PublicCatalogueSort = "relevance" | "name" | "price-asc" | "price-desc";

function readAdminHeaderToken(request: Request) {
  const header = request.headers.get(ADMIN_AUTHORIZATION_HEADER) ?? "";
  const match = /^Bearer\s+([A-Fa-f0-9]{64})$/i.exec(header.trim());
  return match?.[1] ?? null;
}

/** Catalogue prices are visible to a signed-in web admin or a valid mobile admin OTP session. */
export async function catalogueRatesVisible(request?: Request) {
  if (await getAdminSession()) return true;
  if (!request) return false;
  const token = readAdminHeaderToken(request);
  if (!token) return false;
  return Boolean(await adminFromMobileToken(token));
}

/** Price sort reveals relative cost, so non-admins always fall back to relevance. */
export function publicCatalogueSort(sort: string | null | undefined, showRates: boolean): PublicCatalogueSort {
  if (sort === "name") return "name";
  if (showRates && (sort === "price-asc" || sort === "price-desc")) return sort;
  return "relevance";
}

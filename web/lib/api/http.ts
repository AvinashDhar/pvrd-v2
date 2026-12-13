import { NextResponse } from "next/server";
import { accountFromToken, getRequestAccount, type CatalogueAccount } from "@/lib/auth/session";
import { roleLabel } from "@/lib/auth/access";
import {
  MAX_SINGLE_UPLOAD_REQUEST_BYTES,
  contentLengthError,
  isUploadSizeMessage,
  megabytesLabel,
  validateImageFile,
} from "@/lib/storage/upload-limits";

const attempts = new Map<string, number[]>();

export function clientAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function tooManyAttempts(key: string, limit = 10, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    attempts.set(key, recent);
    return true;
  }
  recent.push(now);
  attempts.set(key, recent);
  return false;
}

export function apiError(error: string, status: number, field?: string) {
  return NextResponse.json(field ? { error, field } : { error }, { status });
}

export function publicOrigin(request: Request) {
  const configured = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  if (host) return `${proto}://${host}`;
  return new URL(request.url).origin;
}

export function absoluteUrl(request: Request, value: string | null | undefined) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return `${publicOrigin(request)}${value}`;
  return value;
}

export async function requestAccount(request: Request) {
  const result = await getRequestAccount(request);
  if (result.invalidToken) return { account: null as CatalogueAccount | null, response: apiError("Sign in again.", 401) };
  return { account: result.account, response: null };
}

export function presentAccount(account: CatalogueAccount, request: Request) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    mobile: account.mobile,
    whatsapp: account.whatsapp,
    userType: account.userType,
    role: roleLabel(account.userType),
    state: account.state,
    city: account.city,
    pinCode: account.pinCode,
    addressLine1: account.addressLine1,
    addressLine2: account.addressLine2,
    status: account.status,
    photoUrl: absoluteUrl(request, account.photoUrl),
    lastLoginAt: account.lastLoginAt?.toISOString() ?? null,
    createdAt: account.createdAt.toISOString(),
  };
}

export async function accountFromIssuedToken(token: string) {
  return accountFromToken(token);
}

export async function readPayload(request: Request, options?: { maxBytes?: number }) {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await request.json().catch(() => null);
    const fields: Record<string, string> = {};
    if (body && typeof body === "object") {
      for (const [key, value] of Object.entries(body)) {
        if (typeof value === "string" || typeof value === "number") fields[key] = String(value);
      }
    }
    return {
      fields,
      photo: null as File | null,
      visitingCard: null as File | null,
      error: null as string | null,
      field: undefined as string | undefined,
    };
  }

  const maxBytes = options?.maxBytes ?? MAX_SINGLE_UPLOAD_REQUEST_BYTES;
  const oversized = contentLengthError(request, maxBytes);
  if (oversized) {
    return { fields: {}, photo: null as File | null, visitingCard: null as File | null, error: oversized, field: "photo" };
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (isUploadSizeMessage(message) || /body|limit|large/i.test(message)) {
      return {
        fields: {},
        photo: null as File | null,
        visitingCard: null as File | null,
        error: `This upload is too large. Keep the request under ${megabytesLabel(maxBytes)}.`,
        field: "photo",
      };
    }
    return { fields: {}, photo: null as File | null, visitingCard: null as File | null, error: "The request body could not be read.", field: undefined };
  }
  const fields: Record<string, string> = {};
  let photo: File | null = null;
  let visitingCard: File | null = null;
  for (const [key, value] of form.entries()) {
    if (value instanceof File) {
      if (key === "photo" && value.size > 0) photo = value;
      if (key === "visitingCard" && value.size > 0) visitingCard = value;
      continue;
    }
    fields[key] = value;
  }
  if (photo) {
    const invalid = validateImageFile(photo);
    if (invalid) return { fields, photo: null, visitingCard: null, error: invalid, field: "photo" };
  }
  if (visitingCard) {
    const invalid = validateImageFile(visitingCard);
    if (invalid) return { fields, photo, visitingCard: null, error: invalid, field: "visitingCard" };
  }
  return { fields, photo, visitingCard, error: null as string | null, field: undefined as string | undefined };
}

export function failureStatus(error: string) {
  if (isUploadSizeMessage(error)) return 413;
  if (/already uses/i.test(error)) return 409;
  if (/incorrect/i.test(error)) return 401;
  if (/waiting|deactivated|blocked|cannot sign in/i.test(error)) return 403;
  return 400;
}

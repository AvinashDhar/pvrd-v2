import { NextResponse } from "next/server";
import { apiError, clientAddress, readPayload, tooManyAttempts } from "@/lib/api/http";
import { requestAdminMobileOtp } from "@/lib/auth/admin-mobile";

export async function POST(request: Request) {
  if (tooManyAttempts(`admin-otp:${clientAddress(request)}`, 8)) {
    return apiError("Too many attempts. Wait a few minutes and try again.", 429);
  }
  const payload = await readPayload(request);
  if (payload.error) return apiError(payload.error, 400, payload.field);
  const result = await requestAdminMobileOtp(payload.fields.identifier ?? "");
  if (!result.ok) return apiError(result.error, 400, result.field);
  return NextResponse.json({
    data: {
      mobileHint: result.mobileHint,
      expiresAt: result.expiresAt.toISOString(),
      ...(result.devCode ? { devCode: result.devCode } : {}),
    },
  });
}

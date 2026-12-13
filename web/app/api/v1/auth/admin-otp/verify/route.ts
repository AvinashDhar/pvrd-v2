import { NextResponse } from "next/server";
import { apiError, clientAddress, readPayload, tooManyAttempts } from "@/lib/api/http";
import { verifyAdminMobileOtp } from "@/lib/auth/admin-mobile";

export async function POST(request: Request) {
  if (tooManyAttempts(`admin-otp-verify:${clientAddress(request)}`, 12)) {
    return apiError("Too many attempts. Wait a few minutes and try again.", 429);
  }
  const payload = await readPayload(request);
  if (payload.error) return apiError(payload.error, 400, payload.field);
  const result = await verifyAdminMobileOtp(payload.fields.identifier ?? "", payload.fields.code ?? "");
  if (!result.ok) return apiError(result.error, 400, result.field);
  return NextResponse.json({
    data: {
      token: result.token,
      expiresAt: result.expiresAt.toISOString(),
      admin: result.admin,
    },
  });
}

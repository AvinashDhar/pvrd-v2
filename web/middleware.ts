import { NextResponse, type NextRequest } from "next/server";

function corsHeaders(origin: string | null) {
  const allow =
    origin &&
    (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      Boolean(process.env.CORS_ORIGINS?.split(",").map((v) => v.trim()).includes(origin)))
      ? origin
      : process.env.NODE_ENV !== "production"
        ? origin || "*"
        : null;

  const headers = new Headers();
  if (allow) {
    headers.set("Access-Control-Allow-Origin", allow);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
    headers.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, Accept, X-Requested-With, X-Admin-Authorization",
    );
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

export function middleware(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/api/v1")) {
    return NextResponse.next();
  }

  const origin = request.headers.get("origin");
  const headers = corsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers });
  }

  const response = NextResponse.next();
  headers.forEach((value, key) => response.headers.set(key, value));
  return response;
}

export const config = {
  matcher: ["/api/v1/:path*"],
};

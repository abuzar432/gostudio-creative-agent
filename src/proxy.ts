import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, isAuthEnabled } from "@/lib/server/auth";

export function proxy(request: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Always allow the login page, auth endpoints, and boolean health check.
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/health"
  ) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  // Optimistic fast-path check; Server Components and API handlers perform
  // full HMAC signature + expiry verification.
  if (!hasSessionCookie) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: {
            message: "Please sign in to access the creative agent.",
            code: "UNAUTHORIZED",
            status: 401,
            retryable: false,
          },
        },
        { status: 401 },
      );
    }

    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};

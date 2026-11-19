import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password"];

// Optimistic redirect only: it checks that a session cookie exists, not that it
// is valid. The (app) layout and every Server Action verify the session, and the
// auth pages send a verified user to the dashboard. Auth pages are never
// redirected here, so a stale cookie cannot bounce between /login and /.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthPage = AUTH_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  if (isAuthPage || getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.[^/]+$).*)"],
};

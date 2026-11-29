import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const REFRESH_COOKIE = "refreshToken";

const PROTECTED_PATHS = ["/profile"];
const AUTH_PATHS = ["/login", "/signup"];

function matches(pathname: string, paths: string[]) {
  return paths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

/**
 * Next.js 16 proxy (previously `middleware.ts`).
 *
 * This is the first line of defense and only checks whether the httpOnly
 * refresh cookie exists — it cannot verify the JWT because that lives on the
 * API server. The API + `RequireAuth` component still verify the real session.
 *
 * Important: when the frontend and API are on different sites (e.g. Vercel +
 * Render/EC2), the refresh cookie belongs to the API domain and is not visible
 * here. In that case we let the client-side <RequireAuth> guard redirect.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(REFRESH_COOKIE)?.value);

  if (matches(pathname, PROTECTED_PATHS) && !hasSession) {
    // Cross-site deployment: the cookie is on the API domain, so we cannot
    // reliably detect a session here. Let <RequireAuth> handle it.
    return NextResponse.next();
  }

  if (matches(pathname, AUTH_PATHS) && hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/profile";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/profile", "/profile/:path*", "/login", "/signup"],
};

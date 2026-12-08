import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate: unauthenticated visitors to app areas are redirected to the right login.
 * Role checks (CLIPPER vs MANAGER/ADMIN) happen server-side in each area's layout and in
 * every API handler — this middleware is a convenience, not the security boundary.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = !!req.cookies.get("ce_session")?.value;

  // TikTok URL-ownership file at the site root (/tiktokXXXX.txt), configured by an admin.
  const tiktokFile = pathname.match(/^\/(tiktok[A-Za-z0-9]+\.txt)$/);
  if (tiktokFile) {
    const url = req.nextUrl.clone();
    url.pathname = "/api/site-verification/tiktok";
    url.searchParams.set("file", tiktokFile[1]!);
    return NextResponse.rewrite(url);
  }

  if (pathname.startsWith("/login") && req.nextUrl.searchParams.get("ref")) {
    // Remember the referral code across the OAuth round-trip.
    const res = NextResponse.next();
    const ref = req.nextUrl.searchParams.get("ref")!;
    if (/^[A-Z0-9]{4,16}$/i.test(ref)) {
      res.cookies.set("ce_ref", ref.toUpperCase(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86_400, secure: process.env.NODE_ENV === "production" });
    }
    return res;
  }

  if (hasSession) return NextResponse.next();
  if (pathname.startsWith("/clipper")) return NextResponse.redirect(new URL("/login", req.url));
  if ((pathname.startsWith("/manager") && pathname !== "/manager/login") || pathname.startsWith("/admin")) {
    return NextResponse.redirect(new URL("/manager/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/clipper/:path*", "/manager/:path*", "/admin/:path*", "/login", "/:file(tiktok[A-Za-z0-9]+\\.txt)"] };

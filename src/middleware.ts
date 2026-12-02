import { NextResponse, type NextRequest } from "next/server";

// Quick first gate: no owner cookie -> straight to login. The real check (session in the
// database) happens in every owner page, API route and server action.
const OPEN = new Set(["/admin/login", "/api/admin/login", "/api/admin/setup"]);

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN.has(pathname)) return NextResponse.next();
  if (req.cookies.get("att_owner")?.value) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};

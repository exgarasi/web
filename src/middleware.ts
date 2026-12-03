import { NextResponse, type NextRequest } from "next/server";
import { resolvePortalRoute } from "@/lib/portal-routing";

// Keep the Edge middleware convention for OpenNext/Cloudflare compatibility.
// Next.js 16 deprecates this filename in favor of proxy.ts, but the current
// Cloudflare OpenNext runtime supports Edge middleware; Node proxy support is
// not the path used here.
export function middleware(request: NextRequest) {
  const decision = resolvePortalRoute(
    request.nextUrl.hostname,
    request.nextUrl.pathname,
    request.nextUrl.search,
  );

  if (decision.kind === "next") return NextResponse.next();

  const url = request.nextUrl.clone();

  if (decision.kind === "rewrite") {
    url.pathname = decision.pathname;
    return NextResponse.rewrite(url);
  }

  url.hostname = decision.hostname;
  url.pathname = decision.pathname;
  url.search = decision.search;
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

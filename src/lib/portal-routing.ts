export type PortalRouteDecision =
  | { kind: "next" }
  | { kind: "rewrite"; pathname: string }
  | { kind: "redirect"; hostname: string; pathname: string; search: string };

const CUSTOMER_HOST = "exgarasi.id";
const SELLER_HOST = "seller.exgarasi.id";
const ADMIN_HOST = "admin.exgarasi.id";

function isPath(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isSharedPath(pathname: string) {
  return [
    "/api",
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
  ].some((prefix) => isPath(pathname, prefix));
}

function isStaticAsset(pathname: string) {
  return pathname.startsWith("/_next/")
    || /\/[^/]+\.[^/]+$/.test(pathname)
    || pathname === "/robots.txt"
    || pathname === "/sitemap.xml"
    || pathname === "/manifest.webmanifest";
}

function redirectTo(hostname: string, pathname: string, search: string): PortalRouteDecision {
  return { kind: "redirect", hostname, pathname, search };
}

/**
 * Resolves the public hostname to one of the three EXGARASI portals.
 * This is presentation/routing only. Authorization remains enforced by
 * server-side role checks and PostgreSQL policies on every protected action.
 */
export function resolvePortalRoute(
  hostname: string,
  pathname: string,
  search = "",
): PortalRouteDecision {
  const host = hostname.toLowerCase().replace(/:\d+$/, "");

  if (host === "www.exgarasi.id") {
    return redirectTo(CUSTOMER_HOST, pathname, search);
  }

  if (host === CUSTOMER_HOST) {
    if (isPath(pathname, "/seller")) return redirectTo(SELLER_HOST, pathname, search);
    if (isPath(pathname, "/admin")) return redirectTo(ADMIN_HOST, pathname, search);
    return { kind: "next" };
  }

  if (host === SELLER_HOST) {
    if (isPath(pathname, "/admin")) return redirectTo(ADMIN_HOST, pathname, search);
    if (pathname === "/") return { kind: "rewrite", pathname: "/seller/dashboard" };
    if (isPath(pathname, "/seller") || isSharedPath(pathname) || isStaticAsset(pathname)) {
      return { kind: "next" };
    }
    return redirectTo(CUSTOMER_HOST, pathname, search);
  }

  if (host === ADMIN_HOST) {
    if (isPath(pathname, "/seller")) return redirectTo(SELLER_HOST, pathname, search);
    if (pathname === "/") return { kind: "rewrite", pathname: "/admin/dashboard" };
    if (isPath(pathname, "/admin") || isSharedPath(pathname) || isStaticAsset(pathname)) {
      return { kind: "next" };
    }
    return redirectTo(CUSTOMER_HOST, pathname, search);
  }

  return { kind: "next" };
}

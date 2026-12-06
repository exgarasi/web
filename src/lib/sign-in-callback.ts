const CUSTOMER_CALLBACK_PATH = /^\/(?:cart|checkout|orders(?:\/[a-z\d_-]+)?|catalog(?:\/[a-z\d_-]+)?|account(?:\/(?:dashboard|profile|addresses))?)\/?$/i;

function getPortalDefault(hostname: string) {
  const host = hostname.toLowerCase().replace(/:\d+$/, "");
  if (host === "seller.exgarasi.id") return "/seller/dashboard";
  if (host === "admin.exgarasi.id") return "/admin/dashboard";
  return "/account/dashboard";
}

function isSafePathForHost(hostname: string, pathname: string) {
  const host = hostname.toLowerCase().replace(/:\d+$/, "");

  if (host === "seller.exgarasi.id") return /^\/seller\/[a-z\d/_-]+$/i.test(pathname);
  if (host === "admin.exgarasi.id") return /^\/admin\/[a-z\d/_-]+$/i.test(pathname);
  if (pathname.startsWith("/seller/") || pathname.startsWith("/admin/")) return false;

  return CUSTOMER_CALLBACK_PATH.test(pathname);
}

/**
 * Accept only app-page destinations on the current portal origin. This keeps
 * login callbacks local and prevents cross-portal or open-redirect targets.
 */
export function resolveSignInCallbackURL(
  candidate: string | null | undefined,
  currentOrigin: string,
  hostname: string,
) {
  const fallback = getPortalDefault(hostname);
  if (!candidate || candidate !== candidate.trim() || candidate.length > 2_048 || /[\\\u0000-\u001f\u007f]/.test(candidate)) return fallback;
  if (candidate.startsWith("//")) return fallback;

  let origin: URL;
  let target: URL;
  try {
    origin = new URL(currentOrigin);
    target = new URL(candidate, origin);
  } catch {
    return fallback;
  }

  if (target.origin !== origin.origin || target.username || target.password) return fallback;
  if (!isSafePathForHost(hostname, target.pathname)) return fallback;

  return `${target.pathname}${target.search}${target.hash}`;
}

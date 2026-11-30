const TRUSTED_HOSTS = new Set(["exgarasi.id", "www.exgarasi.id", "localhost"]);

export function resolveSellerInvitationBaseUrl(requestUrl: string): URL | null {
  try {
    // The incoming request origin is the source of truth. Do not trust an
    // environment-provided public URL or an arbitrary forwarded-host header.
    const request = new URL(requestUrl);
    const host = request.hostname.toLowerCase();
    const trustedHost = TRUSTED_HOSTS.has(host)
      || host.endsWith(".exgarasi-id.workers.dev");
    const secureTransport = request.protocol === "https:"
      || (host === "localhost" && request.protocol === "http:");

    if (!trustedHost || !secureTransport || request.username || request.password) {
      return null;
    }

    return new URL(request.origin);
  } catch {
    return null;
  }
}

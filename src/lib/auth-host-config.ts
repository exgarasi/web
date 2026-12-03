export type AuthDeploymentEnvironment = "production" | "preview" | "development";

const PRODUCTION_AUTH_HOSTS = [
  "exgarasi.id",
  "www.exgarasi.id",
  "seller.exgarasi.id",
  "admin.exgarasi.id",
] as const;

const DEVELOPMENT_AUTH_HOSTS = ["localhost", "127.0.0.1"] as const;

function parseExactHosts(value: string): string[] {
  const hosts = value.split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (hosts.length === 0) {
    throw new Error("AUTH_ALLOWED_HOSTS must contain at least one exact hostname.");
  }

  for (const host of hosts) {
    if (host.includes("*") || host.includes("/") || host.includes("@")) {
      throw new Error("AUTH_ALLOWED_HOSTS must use exact hostnames; wildcards and URLs are not allowed.");
    }

    let parsed: URL;
    try {
      parsed = new URL(`https://${host}`);
    } catch {
      throw new Error(`Invalid hostname in AUTH_ALLOWED_HOSTS: ${host}`);
    }

    if (parsed.hostname !== host || parsed.port || parsed.pathname !== "/") {
      throw new Error(`AUTH_ALLOWED_HOSTS must contain hostnames only: ${host}`);
    }
  }

  if (new Set(hosts).size !== hosts.length) {
    throw new Error("AUTH_ALLOWED_HOSTS must not contain duplicate hostnames.");
  }

  return hosts;
}

export function resolveAuthHostConfig(
  environment: AuthDeploymentEnvironment,
  configuredAllowedHosts = "",
) {
  if (environment === "production") {
    // Production is deliberately immutable: runtime variables cannot expand
    // the trusted production host boundary.
    const allowedHosts = [...PRODUCTION_AUTH_HOSTS];
    return {
      allowedHosts,
      trustedOrigins: allowedHosts.map((host) => `https://${host}`),
      protocol: "https" as const,
    };
  }

  if (environment === "preview") {
    const allowedHosts = parseExactHosts(configuredAllowedHosts);
    const productionHosts = new Set<string>(PRODUCTION_AUTH_HOSTS);
    if (allowedHosts.some((host) => productionHosts.has(host))) {
      throw new Error("Preview authentication must not trust a Production portal hostname.");
    }

    return {
      allowedHosts,
      trustedOrigins: allowedHosts.map((host) => `https://${host}`),
      protocol: "https" as const,
    };
  }

  if (environment === "development") {
    return {
      allowedHosts: [...DEVELOPMENT_AUTH_HOSTS],
      trustedOrigins: ["http://localhost:3000", "http://127.0.0.1:3000"],
      protocol: "http" as const,
    };
  }

  throw new Error("AUTH_DEPLOYMENT_ENV must be production, preview, or development.");
}

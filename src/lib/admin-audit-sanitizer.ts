const SENSITIVE_AUDIT_TOKENS = new Set([
  "email", "phone", "whatsapp", "token", "password", "secret", "document", "payload",
  "authorization", "key", "access", "refresh", "address", "identity", "passport", "bank",
  "card", "cookie", "session", "credential", "ssn", "ktp",
]);
const SENSITIVE_AUDIT_COMPOUNDS = ["reviewnote", "apikey", "accesskey", "refreshtoken", "ipaddress", "bankaccount", "cardnumber", "creditcard"];

const MAX_AUDIT_DEPTH = 12;
const MAX_AUDIT_COLLECTION_SIZE = 100;

export function sanitizeAuditMetadata(value: unknown, depth = 0): unknown {
  if (depth >= MAX_AUDIT_DEPTH) return "[truncated]";
  if (Array.isArray(value)) {
    return value.slice(0, MAX_AUDIT_COLLECTION_SIZE).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (!value || typeof value !== "object") return value;

  const entries = Object.entries(value).slice(0, MAX_AUDIT_COLLECTION_SIZE);
  return Object.fromEntries(
    entries
      .filter(([key]) => !isSensitiveAuditKey(key))
      .map(([key, item]) => [key, sanitizeAuditMetadata(item, depth + 1)]),
  );
}

function isSensitiveAuditKey(key: string): boolean {
  const normalized = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  const compact = normalized.replaceAll("_", "");
  return normalized.split("_").some((token) => SENSITIVE_AUDIT_TOKENS.has(token))
    || SENSITIVE_AUDIT_COMPOUNDS.some((token) => compact.includes(token));
}

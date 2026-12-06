const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_.$-]{0,127}$/;
const SQLSTATE = /^[0-9A-Z]{5}$/;

type ErrorFields = {
  name?: unknown;
  code?: unknown;
  cause?: unknown;
  schema_name?: unknown;
  table_name?: unknown;
  column_name?: unknown;
  constraint_name?: unknown;
};

function safeIdentifier(value: unknown): string | undefined {
  return typeof value === "string" && SAFE_IDENTIFIER.test(value) ? value : undefined;
}

/** Returns database error classifications only; never includes messages, SQL, or parameters. */
export function getSafeAdminErrorDiagnostics(error: unknown, operation: string) {
  const diagnostics: {
    event: "admin.category.write_failed";
    operation: "create" | "update";
    errorName?: string;
    sqlState?: string;
    schema?: string;
    table?: string;
    column?: string;
    constraint?: string;
  } = {
    event: "admin.category.write_failed",
    operation: operation === "create" ? "create" : "update",
  };

  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    const fields = current as ErrorFields;
    if (!diagnostics.errorName) diagnostics.errorName = safeIdentifier(fields.name);
    if (!diagnostics.sqlState && typeof fields.code === "string" && SQLSTATE.test(fields.code)) {
      diagnostics.sqlState = fields.code;
    }
    diagnostics.schema ??= safeIdentifier(fields.schema_name);
    diagnostics.table ??= safeIdentifier(fields.table_name);
    diagnostics.column ??= safeIdentifier(fields.column_name);
    diagnostics.constraint ??= safeIdentifier(fields.constraint_name);
    current = fields.cause;
  }

  return Object.fromEntries(Object.entries(diagnostics).filter(([, value]) => value !== undefined)) as typeof diagnostics;
}

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString) {
  throw new Error("MIGRATION_DATABASE_URL is required. Never run schema migrations with the application DATABASE_URL.");
}

const sql = postgres(connectionString, { max: 1, prepare: false });
try {
  const directory = path.join(process.cwd(), "database");
  const files = (await readdir(directory))
    .filter((name) => /^[0-9]{4}_.*\\.sql$/.test(name))
    .sort();
  const sourceFiles = new Set(files);

  // Supabase CLI owns supabase_migrations.schema_migrations. This custom runner
  // must never replay SQL against a database that already has managed history:
  // the two ledgers can drift, and a missing app-ledger row is not proof that a
  // migration is safe to execute again.
  const managedTable = await sql`select to_regclass('supabase_migrations.schema_migrations') as relation`;
  if (managedTable[0]?.relation) {
    const managedCount = await sql`select count(*)::int as count from supabase_migrations.schema_migrations`;
    if (Number(managedCount[0]?.count ?? 0) > 0) {
      throw new Error(
        "Managed Supabase migration history already exists. Refusing to run the custom migration runner; reconcile migration history and use the reviewed Supabase migration workflow."
      );
    }
  }

  const ledgerTable = await sql`select to_regclass('public.schema_migrations') as relation`;
  if (ledgerTable[0]?.relation) {
    const applied = await sql`select filename from public.schema_migrations order by filename`;
    const missingSource = applied
      .map((row) => String(row.filename))
      .filter((filename) => !sourceFiles.has(filename));
    if (missingSource.length > 0) {
      throw new Error(
        "Application migration ledger references SQL files missing from this checkout. Refusing to run. Reconcile these files first: " +
        missingSource.join(", ")
      );
    }
  } else {
    await sql`create table public.schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    )`;
  }

  for (const filename of files) {
    const exists = await sql`select 1 from public.schema_migrations where filename = ${filename}`;
    if (exists.length) {
      process.stdout.write("skip " + filename + "\\n");
      continue;
    }
    process.stdout.write("apply " + filename + "\\n");
    const contents = await readFile(path.join(directory, filename), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(contents).simple();
      await tx`insert into public.schema_migrations(filename) values (${filename})`;
    });
  }
  process.stdout.write("Database migrations complete.\\n");
} finally {
  await sql.end();
}

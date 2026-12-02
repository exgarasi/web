# EXGARASI Marketplace

EXGARASI is a hybrid automotive marketplace for EXGARASI Official inventory and invited partner sellers.

## Product model
- Hybrid marketplace: EXGARASI Official + partner stores
- Seller onboarding: invitation-based, with admin review/approval
- Initial vertical: automotive (diecast, parts, accessories and lifestyle)
- Revenue model: commission on eligible completed partner-store sales

## Application stack
- Next.js App Router, React and TypeScript
- Tailwind CSS and Lucide icons
- Better Auth with PostgreSQL-backed sessions
- PostgreSQL via Cloudflare Hyperdrive and Drizzle ORM
- Cloudflare Workers with the OpenNext adapter
- Cloudflare R2 for product media

## Repository structure
- `src/app/`: pages, layouts, route handlers and route-specific UI
- `src/components/`: shared UI components
- `src/lib/`: authentication, request context and shared server utilities
- `src/db/`: database and auth schema access
- `database/`: ordered SQL migrations and database smoke tests
- `docs/`: architecture, deployment and implementation notes
- `scripts/`: controlled maintenance tasks such as the migration runner
- `.github/workflows/`: CI validation; Cloudflare Workers Builds manages Production deployment from `main`

This is a modular monolith. Keep domain logic in the existing application structure until a real maintenance need justifies introducing additional module boundaries. Do not create duplicate apps or parallel implementations.

## Environments and deployment safety
- Live Worker: `exgarasi`; Cloudflare Workers Builds tracks `main`, auto-build is enabled, and Preview builds are disabled.
- A merge to `main` triggers the Production build/deploy. Do not merge or deploy without explicit owner approval.
- Supabase `EXGARASI-dev` is the database used by the currently deployed Production application. Treat every schema migration against it as Production-impacting.
- No Preview Worker, Preview R2 bucket, or separate Supabase project is authorized or created.
- Do not run migrations or alter database data without explicit owner approval.

## Database change policy
SQL files in `database/` are ordered migration history. Keep applied migration files immutable, even if a later migration corrects or supersedes earlier behavior. Add a new numbered migration for subsequent schema changes. Do not delete or rename applied migrations to make the directory look cleaner.

The read-only audit found 43 Supabase-managed migration entries and 27 rows in `public.schema_migrations`; 16 managed entries are not represented in the application ledger, and several managed names differ from source filenames. See `docs/migration-history-reconciliation.md`. Do not replay migrations or write ledger rows until the owner approves a reviewed reconciliation plan. The custom migration runner refuses to run when managed history already exists.

## Local development
1. Install dependencies with `npm install`.
2. Create local-only `.dev.vars` from `.dev.vars.example`; never commit real credentials.
3. Run `npm run dev` for the Next.js development server.
4. Run `npm run cf:build` only with local/test-only configuration; never point local development at Production.

## Quality checks
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run cf:build`

GitHub Actions runs validation. Cloudflare Workers Builds auto-builds Production from `main`; Preview builds are disabled.

## Current implementation scope
The repository includes the storefront, buyer authentication, seller invitation/verification flows, Admin catalog tools, cart/checkout foundations, category and vehicle listing management, and Seller bulk CSV workflows. Production readiness remains gated by migration-ledger reconciliation, release sequencing, end-to-end verification, and completion of payment, shipping, refund and finance workflows.

See:
- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Implementation plan](docs/implementation-plan.md)
- [Seller bulk products](docs/seller-bulk-products.md)

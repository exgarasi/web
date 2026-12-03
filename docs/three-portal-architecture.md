# EXGARASI Three-Portal Architecture

## Official portals

- Customer marketplace: `https://exgarasi.id`
- Seller Center: `https://seller.exgarasi.id`
- Admin Center: `https://admin.exgarasi.id`

Order tracking remains inside the Customer portal under the account/order experience. There is no fourth tracking portal.

## Shared application foundation

- One GitHub repository: `exgarasi/web`
- One Next.js App Router application and modular monolith
- One Cloudflare Worker service: `exgarasi`
- One Supabase PostgreSQL project and shared identity store
- One Cloudflare R2 media bucket
- Portal-specific layouts and navigation are selected by hostname
- Server-side role and store-membership checks remain authoritative; hostname routing is never authorization

## Authentication

Better Auth accepts only the three production portal hosts plus the existing `www` alias. Cross-subdomain session cookies are shared at the `.exgarasi.id` parent domain so a signed-in user can move between the three portals without a second login. Cookies remain Secure in production, HttpOnly and SameSite=Lax.

The parent-domain cookie is sent by browsers to all subdomains, including the existing media hostname. Keep all subdomains under EXGARASI control; do not delegate untrusted subdomains or host user-generated active content on them. If that trust boundary changes, replace shared cookies with a centralized SSO design before adding the host.

## Routing rules

- `exgarasi.id` serves the storefront; `/seller/*` and `/admin/*` redirect to their portal host.
- `seller.exgarasi.id/` rewrites internally to `/seller/dashboard`.
- `admin.exgarasi.id/` rewrites internally to `/admin/dashboard`.
- Shared authentication and API routes remain reachable on each portal.
- Cross-portal navigation redirects to the corresponding canonical host.
- `www.exgarasi.id` redirects to `exgarasi.id`.

Routing is a presentation boundary only. Every page, Route Handler, Server Action and database operation must continue enforcing role, permission, ownership and RLS checks.

## Cloudflare rollout requirements

The active zone currently has Worker custom domains for `exgarasi.id` and `www.exgarasi.id` only. Seller and Admin hostnames must be attached to the existing `exgarasi` Worker and validated with TLS before enabling links or public DNS.

No Worker domain, DNS record, Supabase schema, migration, secret, R2 binding, or Production setting is changed by this code branch. Production attachment is a separate release step requiring owner approval.

## Release gates

1. CI passes lint, typecheck, unit tests, Next.js build and OpenNext Cloudflare build.
2. Verify Better Auth login, logout, Google OAuth callback, email verification and password reset on all three hosts.
3. Verify session continuity across Customer → Seller → Admin and session revocation.
4. Verify non-seller and non-admin accounts are denied on protected portals.
5. Verify seller store membership isolation and admin permission boundaries.
6. Attach hostnames to the existing Worker only after code and authentication tests pass.
7. Keep database migration and backup/restore release gates separate; this portal split requires no database schema migration.

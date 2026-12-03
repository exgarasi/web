# Authentication host configuration

Better Auth host resolution is environment-scoped and fail-closed. There is no Production fallback URL.

## Production Worker

- `AUTH_DEPLOYMENT_ENV=production`
- Production host allowlist is fixed in code to `exgarasi.id`, `www.exgarasi.id`, `seller.exgarasi.id` and `admin.exgarasi.id`.
- Runtime variables cannot add extra Production hosts.
- Parent-domain session cookies are enabled only in Production.

## Preview Worker

Configure these as Preview Worker variables before testing Preview authentication:

- `AUTH_DEPLOYMENT_ENV=preview`
- `AUTH_ALLOWED_HOSTS`: comma-separated exact Preview hostname(s), without scheme, path, wildcard or port.
- Use the Preview Worker origin(s) only. Do not include any Production portal hostname.
- Keep Preview `AUTH_SECRET` and database credentials isolated from Production. Do not reuse Production secrets or the Production database for Preview auth tests.
- **Current infrastructure warning:** the checked-in `wrangler.jsonc` binds Hyperdrive to the existing database ID and R2 to `exgarasi-media`. A Preview deployment inheriting those bindings can still reach Production data/storage even though its auth host allowlist is isolated. Do not run live Preview sign-up, login, email, OAuth or marketplace writes until separate non-production Hyperdrive/database credentials and an isolated R2 bucket are configured and verified.
- Preview cookies remain host-only; they are not scoped to `.exgarasi.id`.

If Preview variables are missing or malformed, authentication must fail closed. Never add a wildcard such as `*.workers.dev`.

## Local development

The default non-production environment accepts only `localhost` and `127.0.0.1` over HTTP.

## Release verification

Test sign-in, sign-out, email verification, password reset and Google OAuth callbacks separately in an isolated Preview environment and Production. Verify Preview database and R2 bindings are non-production before any live Preview test. Confirm Preview callback URLs and cookies never reference Production. These tests must be completed before the release PR is marked ready for review.

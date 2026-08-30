# Stock Keeper

Stock Keeper is a small family inventory application for exactly two active accounts: one `PROVIDER` and one `SELLER`. Both accounts use the same application capabilities. The app tracks stock through an append-only inventory ledger and stores data in Cloudflare D1.

## Current scope

- Next.js App Router with TypeScript and Tailwind CSS.
- Cloudflare Workers deployment through `@opennextjs/cloudflare`.
- Cloudflare D1 for application data.
- Server-side authentication with PBKDF2 password hashes, opaque sessions, and CSRF protection.
- Protected catalog management for categories and products.
- Protected inventory with two balances per product (warehouse / market), types In-Stock, In-Market, Sold, Returned, Lost, Expired, and Adjustment, optional expiry, corrections, and ledger history.
- English / Arabic UI toggle via cookie; product names stay as entered.
- Cairo (`Africa/Cairo`) display and input timezone; timestamps are stored as UTC ISO strings. Expiry is a calendar date as typed.
- Mobile-first browsing: inventory stock cards appear before the entry form, movement and history have in-page shortcuts, the ledger becomes readable cards on phones, and product editing is collapsed until opened in the catalog.
- No SKU field, payments, accounting, customers, invoices, revenue, email, analytics, or public registration.

The detailed implementation and operations reference is [docs/project-reference.md](docs/project-reference.md).

## Verified current status

As of 2026-08-31, staging is serving `https://stock-keeper-staging.stock-keeper.workers.dev`. The latest listed staging deployment is version `79b93e3d-c738-4cec-84a5-4934b106aeaa`, created on 2026-08-16. Remote staging reported no pending D1 migrations during this audit.

The live home, login, catalog, and inventory pages loaded successfully. The catalog and inventory pages correctly require sign-in. The English/Arabic toggle persisted across reloads and Arabic rendered with right-to-left layout. This audit did not deploy anything or test authenticated business actions in the browser.

## Prerequisites

- Node.js 20 or newer.
- npm.
- A Cloudflare account only for remote staging or production work.
- Wrangler authentication for commands that access Cloudflare remotely.

## Local setup

```text
npm install
npm run d1:migrate:local
npm run dev
```

For the Workers runtime, use:

```text
npm run preview
```

The preview normally serves `http://localhost:8787`. Check `/api/health` for a D1-backed health response. Local D1 state is kept under `.wrangler/`, which is ignored by Git.

## Common commands

```text
npm run dev                 # Next.js development server
npm run preview             # OpenNext build and Wrangler preview
npm run typecheck           # TypeScript check
npm run lint                # ESLint check
npm run build               # OpenNext production build
npm run d1:local -- --command "SELECT 1 AS ok"
npm run d1:migrate:local   # Apply local migrations
npm run test:db             # Fresh local D1 schema/invariant validation
npm run test:auth           # Auth integration validation in a local Worker
npm run cf-typegen          # Regenerate CloudflareEnv typings
npm run deploy:staging      # Build and deploy the staging Worker
npm run deploy:production   # Build and deploy the production Worker
```

## Environments

`wrangler.jsonc` defines separate local, `staging`, and `production` configurations. Each uses a different Worker name and D1 database binding named `DB`. Replace only the matching remote `database_id` after creating the remote databases. Keep `BOOTSTRAP_SECRET` in Wrangler secret storage; do not put it in source control or `.env` files.

Remote database creation uses:

```text
npx wrangler d1 create stock-keeper-staging
npx wrangler d1 create stock-keeper-production
```

Deploy only after the selected database ID and environment secrets have been checked. Remote database migrations are separate from Worker deployment.

## Application entry points

- `/` — home page.
- `/login` — sign-in page.
- `/catalog` — authenticated category and product management.
- `/inventory` — authenticated stock balances, movements, ledger history, and corrections.
- `/api/health` — D1 health check.
- `/api/auth/*` — authentication route handlers documented in the project reference.

## Verification

Before a change is delivered, run:

```text
npm run typecheck
npm run lint
npm run build
npm run test:db
npm run test:auth
```

The test scripts use isolated local D1 persistence paths and do not populate the normal local database with application data.

## Deployment references

- [Cloudflare Next.js on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
- [Cloudflare D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)
- [Cloudflare Wrangler environments](https://developers.cloudflare.com/workers/wrangler/environments/)

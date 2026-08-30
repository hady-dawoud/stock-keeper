# Stock Keeper project reference

Stock Keeper is a small family inventory application for one Provider and one Seller. It tracks product catalog data and an immutable inventory ledger on Cloudflare D1, with a Next.js App Router UI deployed through OpenNext.

## 1. Purpose and roles

The application has exactly two roles:

- `PROVIDER` — the family member who supplies stock
- `SELLER` — the family member who sells at the market

There is one account per role. There is no public registration, no SKU, no payments, and no customer records. Product names are stored exactly as entered.

## Verified current status

As of 2026-08-31, the staging Worker at `https://stock-keeper-staging.stock-keeper.workers.dev` was reachable and served the current public UI. The latest deployment listed by Wrangler was version `79b93e3d-c738-4cec-84a5-4934b106aeaa`, created on 2026-08-16. A remote staging migration check reported no migrations to apply, so migration `0004_two_place_inventory.sql` is applied there.

The live home, login, catalog, and inventory pages were inspected. Public pages exposed the English/Arabic toggle; changing to Arabic persisted across reloads, translated the visible page text, and applied right-to-left document direction. The unauthenticated catalog and inventory pages showed their sign-in gate. Authenticated catalog and inventory mutations were not exercised in this browser audit because no authenticated browser session was used.

The following mobile usability changes are currently in the local source and have not been deployed to staging yet: inventory leads with stock cards and in-page shortcuts, transaction history uses readable cards on narrow screens, catalog product forms are collapsed until selected, and form controls use phone-sized tap targets. Desktop inventory tables remain available at wider breakpoints.

The implementation updates verified in source and reflected in the deployed baseline are:

- `0004_two_place_inventory.sql` — warehouse and market balances, transfer-aware ledger types, optional expiry dates, and rebuilt balance/immutability triggers.
- `lib/inventory/service.ts` and `app/inventory/page.tsx` — two-place stock display, movement location, expiry input/display, and the current movement rules.
- `lib/i18n.ts`, `lib/locale.ts`, `app/locale/actions.ts`, and `app/components/locale-toggle.tsx` — English/Arabic translations, locale cookie, language switch action, and RTL support.
- `app/layout.tsx`, `app/page.tsx`, `app/login/*`, `app/catalog/*`, and `app/inventory/*` — localized page rendering and updated warehouse/market-facing copy.

## 2. Stack and runtime

- Next.js `16.3.0` App Router and TypeScript
- React `19.2.8`
- Tailwind CSS `4.3.3`
- Cloudflare Workers through `@opennextjs/cloudflare` `1.20.2`
- Cloudflare D1 through a Wrangler `DB` binding (`wrangler` package range `^4.120.1`)
- Authentication with Workers Web Crypto PBKDF2 password hashes and opaque session tokens

The application does not use Vercel, next-intl, or paid third-party services.

## 3. Local commands and environments

Use these commands:

```text
npm install
npm run dev
npm run d1:migrate:local
npm run test:db
npm run typecheck
npm run lint
npm run build
npm run preview
npm run test:auth
npm run cf-typegen
npm run deploy:staging
npm run deploy:production
```

`wrangler.jsonc` defines stock-keeper-local, staging, and production. Local D1 state lives under `.wrangler/` and is gitignored. Staging and production each have their own D1 database.

Remote migrations are applied separately from Worker deployment:

```text
npx wrangler d1 migrations apply stock-keeper-staging --remote --env staging
npx wrangler d1 migrations apply stock-keeper-production --remote --env production
```

## 4. Authentication

Server-side route handlers implement bootstrap, login, session, logout, and password change under /api/auth/*.

Only session and CSRF token hashes are stored in D1. State-changing requests require same-origin headers. Authenticated mutations also require the CSRF header to match the CSRF cookie and the stored session hash.

Bootstrap creates exactly one Provider and one Seller, requires BOOTSTRAP_SECRET, and becomes unavailable after the first users exist. Five consecutive failed logins lock the account for 15 minutes. Password changes revoke all existing sessions for that user.

The /login page is the browser sign-in UI. A relative next path is accepted only when it starts with / and does not start with //. Catalog and inventory pages use authenticated Server Actions with the same session and CSRF protections.

## 5. Database — inventory_balances and inventory_transactions

`inventory_balances`:

- `product_id` primary key referencing `products`
- `quantity_in_stock` warehouse quantity, `>= 0`, default 0
- `quantity_in_market` market quantity, `>= 0`, default 0
- `updated_at`

The former `quantity_on_hand` column migrates entirely to `quantity_in_stock`. Market starts at 0. `products_create_balance` inserts `quantity_in_stock = 0, quantity_in_market = 0`.

`inventory_transactions` types: `IN_STOCK`, `IN_MARKET`, `SOLD`, `RETURNED`, `LOST`, `EXPIRED`, `ADJUSTMENT`. Location is `WAREHOUSE` or `MARKET`. `expires_at` is nullable `YYYY-MM-DD`. CHECKs force:

- `IN_STOCK` warehouse and positive delta
- `IN_MARKET` market and positive delta
- `SOLD` market and negative delta
- `RETURNED` market and positive delta
- `LOST` / `EXPIRED` negative delta
- `ADJUSTMENT` any signed delta at a chosen location

Effect formulas used by triggers, tests, and docs:

```
warehouse_effect(row) =
  CASE WHEN transaction_type = 'IN_MARKET' THEN -quantity_abs
       WHEN location = 'WAREHOUSE' THEN quantity_delta
       ELSE 0 END

market_effect(row) =
  CASE WHEN location = 'MARKET' THEN quantity_delta ELSE 0 END
```

`IN_MARKET` therefore decreases warehouse and increases market by the same quantity.

Reconciliation: stored warehouse/market quantities must equal the sums of those effects. Before insert, NEW is not in the table yet; add NEW's effects and reject if either would be `< 0`, or if the existing projection is already inconsistent. After insert, add those effects to the two columns.

Migration `0004` historical mapping:

- `ADD` -> `IN_STOCK` / `WAREHOUSE`
- `SOLD` -> `ADJUSTMENT` decrease / `WAREHOUSE`
- `RETURNED` (old negative) -> `ADJUSTMENT` / `WAREHOUSE` with the same negative delta
- `LOST` / `EXPIRED` / `ADJUSTMENT` -> same type / `WAREHOUSE`
- copied `expires_at` is NULL
- ids and ledger metadata are preserved

Correction compensation: one `ADJUSTMENT` at the original location with `quantity_delta = new - old`. For `IN_MARKET` originals only, also insert a warehouse `ADJUSTMENT` with `old - new` and idempotency key `correction:{id}:warehouse`. `compensation_transaction_id` points at the market/primary row.

`quantity_on_hand` is no longer a database column. The service exposes total quantity as `quantity_in_stock + quantity_in_market`.

The supporting tables are:

- `users` — Provider/Seller credentials, normalized email, account state, lockout counters, and timestamps.
- `sessions` — hashed session and CSRF tokens, expiry, last-seen, and revocation state.
- `categories` — category name, unique normalized name, active state, and timestamps.
- `products` — product name, category, optional description, active/archive state, actor IDs, and timestamps. SKU columns are absent after migration `0003`.
- `inventory_corrections` — correction history, prior-correction chain, old/new quantities and notes, reason, actor, compensation link, and idempotency key.
- `audit_log` — append-only actor, action, entity, state snapshot, reason, request ID, and metadata records.

Important indexes cover session expiry, active product lookup, transaction product/type/creator plus timestamps, correction history, and audit entity/actor plus timestamps. Foreign keys use `ON DELETE RESTRICT` for historical references.

The database triggers create a zeroed balance for every product, reject missing or inconsistent balance projections, reject negative warehouse or market quantities, validate correction compensation entries, update both balance columns after inserts, and reject updates/deletes for transactions, corrections, and audit rows.


## 6. Catalog

The protected /catalog page creates and renames active categories, creates and edits products by name and category, and archives products without deleting historical references. Product names stay as entered. Catalog mutations write append-only audit records.

## 7. Routes

- / home
- /login sign-in
- /catalog catalog workflow
- /inventory ledger and balances
- /api/health Worker/D1 health
- /api/auth/* authentication handlers

Locale is a cookie, not a URL prefix. There is no /ar route.

## 8. Inventory behavior

Two balances per product: warehouse and market.

- In-Stock: add to warehouse
- In-Market: transfer warehouse to market; fail if warehouse would go negative
- Sold: subtract from market
- Returned: add to market (behavior change vs the old subtracting RETURNED)
- Lost / Expired: subtract from the chosen place
- Adjustment: signed change at the chosen place

Optional expiry is included in idempotency matching. Corrections do not change expiry, type, product, location, or occurred-at.


## 9. Timezone note for expiry

`occurred_at` is entered in Cairo local time, converted to UTC for storage, and formatted back in `Africa/Cairo` for display. `expires_at` is a calendar date as typed (`YYYY-MM-DD`) with no timezone conversion. An empty expiry field becomes `NULL`; display must not shift the entered day.

Arabic locale is cookie `stock_keeper_locale` = `en` | `ar`. Root layout sets `lang` and `dir="rtl"` when `ar`. No next-intl. No `/ar` prefix.


## 10. Bootstrap and secrets

Configure BOOTSTRAP_SECRET separately for each environment with Wrangler secret storage. Do not put it in source control or ordinary Wrangler variables.

## 11. Verification

npm run test:db applies migrations to a fresh local D1 database and verifies two-place balances, transfer and market-sale guards, reconciliation, immutability, idempotency, correction compensation, returned-to-market behavior, optional expiry, and rejection of the legacy ADD type.

npm run test:auth builds the OpenNext Worker and verifies bootstrap, login, cookies, CSRF, logout, lockout, and password changes.

## 12. Known boundaries

- No SKU, payments, customers, or extra roles
- No next-intl / locale prefix routing
- Product names stay as entered
- Immutable ledger; quantity-changing corrections only
- New SOLD is market-only; historical sold rows were warehouse adjustments
- RETURNED now adds to market
- IN_MARKET is a transfer, not net new stock
- Expiry is optional and is not editable by correction

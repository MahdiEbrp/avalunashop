# Release runbook — schema, backup and rollback

The shop has no `prisma/migrations` folder: `prisma/schema.prisma` is the single source of truth and
`prisma db push` reconciles the database to it (see `AGENTS.md`). That is a deliberate, workable
choice for a database of this size — but `db push` can emit **destructive DDL** (`DROP COLUMN`,
type changes), so it must never run as part of an automated production deploy. This document is the
manual procedure that makes the strategy safe.

Anything below marked **operator** needs production credentials and a human decision; it is not
something CI should ever do.

---

## 0. Before you start

| Check                 | How                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Two roles exist       | `DATABASE_URL` is the DML-only runtime role; `DIRECT_DATABASE_URL` is the schema owner. Confirm with `SELECT current_user` and `\du`. |
| You know the change   | Print the SQL `db push` would run (step 2). Never push a schema you have not read.                                                    |
| You have a backup     | Step 3 finishes with a verified, restorable dump.                                                                                     |
| You know the rollback | Step 6. A release without a tested rollback is not a release.                                                                         |

Destructive operations — dropped/renamed columns, narrowed types, new `NOT NULL` without a default —
need a **maintenance window**. Additive changes (new table, new nullable column, new index) can ship
during business hours.

## 1. Stage and diff

```bash
# Point at the staging database only.
export DATABASE_URL="$STAGING_DATABASE_URL"
export DIRECT_DATABASE_URL="$STAGING_DIRECT_DATABASE_URL"

npm run db:push            # apply to staging first, never production
# No seed step: staging holds real data. Populate it through the admin panel,
# or import a production-like export; never inject demo fixtures.
npm run build
# The e2e suite is black-box and self-bootstrapping: on an uninstalled database
# it completes the install wizard, and everywhere it creates and deletes
# fixtures. Run it against a throwaway copy, never against staging data you
# need to keep.
npm run test:e2e
```

Run the app against staging and walk the checkout, payment callback and refund paths before touching
production.

## 1b. The migrations that run themselves

`prisma/sql/` is a second, parallel schema path that the runbook above does not cover: **Vercel runs
it on every deploy**, before `next build`, via `scripts/vercel-build.sh` → `scripts/apply-sql.mjs`.
A file dropped into `prisma/sql/` is applied to production on the next deploy, with no manual step
and no PR review beyond the file itself. Treat adding one as a production write.

The rules that make that safe:

| Rule | Why | Enforced by |
| --- | --- | --- |
| Name it `YYYY-MM-DD-<slug>.sql` | Files apply oldest-first; a name without a sortable date is **skipped silently** otherwise | `scripts/list-sql.mjs` exits non-zero, which fails the build |
| Keep every statement idempotent | The whole directory re-runs on every deploy | review; `IF NOT EXISTS`, `DROP … IF EXISTS` |
| One statement per `;`-terminated piece | `apply-sql.mjs` runs each separately, so a later failure leaves earlier ones applied | `scripts/split-sql.mjs` |
| Quote `;` inside string literals correctly | The splitter tracks single-quoted literals and dollar-quoted blocks; an `E'…'` escape string is **not** supported | `tests/unit/scripts/split-sql.test.ts` |

**Constraints are the dangerous kind of migration.** A `CHECK`, a unique key or a foreign key is
validated against the rows already in the table: if one row violates it, the `ALTER` raises, `set -e`
stops the build, and the release does not ship. That is the right outcome, but it is discovered at
deploy time unless you do one of two things:

1. **Repair first, constrain second**, in that order in the same file. The invariants migration
   (`2026-12-05-money-and-stock-invariants.sql`) clamps bad rows to what the app already displays
   before it adds a single constraint, and `tests/unit/scripts/sql-invariants.test.ts` asserts the
   ordering so a later edit cannot quietly reverse it.
2. **Run the file before you merge it.** That suite executes the migration against
   `@electric-sql/pglite` with dirty rows seeded, which is how a `percent <= 100` check on a coupon
   stored as `150` was caught here instead of in production.

Check the live data before writing a new constraint at all:

```sql
-- Example: what a discount/price CHECK would reject today.
SELECT count(*) FROM "Product" WHERE "discount" > "price" OR "stock" < 0;

-- Example: what a value-shape CHECK would reject.
SELECT count(*) FROM "ProductAttributeValue"
WHERE num_nonnulls("valueText","valueNumber","valueBoolean","valueDate","optionId") <> 1;

-- Example: what the attribute-value uniqueness index would collapse.
-- `2026-12-05-attribute-value-uniqueness.sql` deletes the older row of every
-- such group, so this count is the number of rows the deploy will remove.
SELECT count(*) FROM (
  SELECT 1 FROM "ProductAttributeValue"
  GROUP BY "productId", "definitionId", "optionId"
  HAVING count(*) > 1
) AS duplicated_values;
```

**Duplicated attribute values are the one repair that deletes rows on a healthy
database.** The groups are by definition indistinguishable — the key covers
every column that could differ — so nothing is lost but a redundant copy. Run
the count above before merging: a non-zero result is worth eyeballing first, and
several thousand means something wrote in a loop and is worth understanding
before the deploy quietly fixes it.

**A failed statement fails the deploy** (`set -euo pipefail` in `scripts/vercel-build.sh`), so the
old deployment keeps serving and you find out before users do. The failure mode to watch for is the
opposite one: a migration that applies cleanly but does nothing, because a typo put its name outside
the discovery rule. `node scripts/list-sql.mjs` prints exactly what the next deploy will run — check
it before merging a migration.

**One migration creates a table that refuses to be changed.** `2026-12-05-audit-log.sql` adds
`AuditLog` with a `BEFORE UPDATE OR DELETE` trigger: an application `UPDATE`/`DELETE` raises and, if
it is inside a request's transaction, the whole request fails. This is intended — the trail is
evidence. When working with it:

```sql
-- Read it. There is no supported way to write it outside the app.
SELECT "createdAt", "actorId", "action", "entityType", "entityId", "changes"
FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 50;

-- What a given admin did, newest first (uses AuditLog_actorId_createdAt_idx).
SELECT * FROM "AuditLog" WHERE "actorId" = $1 ORDER BY "createdAt" DESC;
```

If a bad row ever has to go — a test run against production by mistake — the trigger must be dropped
by a privileged session (`DROP TRIGGER "AuditLog_append_only" ON "AuditLog"`), the row deleted, and
the trigger recreated from the migration. That is deliberate friction; do not add an application
path that does it, and record in the release notes why it was done.

**One migration changes what a delete does.** `2026-12-05-product-delete-policy.sql` rebuilds
`CartItem_productId_fkey` as `ON DELETE CASCADE`, so deleting a product now deletes the cart lines
that hold it. That is the intended behaviour — a cart line is intent, not history — but it is the
one place in this repository where a schema change silently removes rows as a side effect of an
unrelated action. Two things follow:

- **Archiving is the safe operation, and it is what history gets.** A product with order lines or
  reviews is never deleted; the route archives it and the foreign keys refuse the delete if
  something bypasses the route. If you ever need to delete such a product by hand, you are editing
  history — do it in a maintenance window, not in a migration.
- **Wishlists are disconnected, not cascaded.** The wishlist is an implicit join table with no
  Prisma model, so the delete path disconnects each holder in the same transaction. That is bounded
  by the number of people who wishlisted one product; if that ever grows large enough to matter, the
  fix is an explicit join model, not a bigger transaction.

Two consequences worth knowing:

- The database is migrated **before** the new code starts, so a migration must work with the
  *previous* release still running against it. Additive only; never rename or drop a column the
  running version reads.
- `prisma migrate diff` (step 2) reports the *schema file*, not `prisma/sql/`. A hand-written index
  or constraint in `prisma/sql/` that `schema.prisma` does not declare shows up as drift. Keep the
  two in step, or accept the drift knowingly and say so in the PR.

## 2. See the SQL before it runs

```bash
# Diff the committed schema against the live database without applying it.
npx prisma migrate diff \
  --from-url "$PRODUCTION_DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script > /tmp/schema-diff.sql

cat /tmp/schema-diff.sql      # read it. Every line.
```

If the diff contains `DROP`, `ALTER COLUMN … TYPE`, or a `NOT NULL` addition without a default, it is
a destructive release: schedule the window, announce it, and follow step 4 with the app stopped.

## 3. Back up

```bash
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
pg_dump --format=custom --no-owner --no-acl \
  --dbname="$PRODUCTION_DIRECT_DATABASE_URL" \
  --file="avalunashop-$STAMP.dump"

# An unverified backup is a rumour. Restore it into a scratch database and count rows.
createdb avalunashop_restore_check
pg_restore --no-owner --no-acl --dbname=avalunashop_restore_check "avalunashop-$STAMP.dump"
psql --dbname=avalunashop_restore_check --command \
  "SELECT (SELECT count(*) FROM \"Order\") AS orders, (SELECT count(*) FROM \"User\") AS users;"
```

Compare those counts with production before proceeding. Keep the dump somewhere the deploy role
cannot delete it (object storage with retention, not the app server's disk).

## 4. Apply

```bash
psql --dbname="$PRODUCTION_DATABASE_URL" --command "SELECT pg_advisory_lock(7202401);"

# Data conversion for a type change, in the same transaction as the DDL where possible.
psql --dbname="$PRODUCTION_DATABASE_URL" --file=/tmp/schema-diff.sql

psql --dbname="$PRODUCTION_DATABASE_URL" --command "SELECT pg_advisory_unlock(7202401);"
```

The advisory lock stops two operators (or an operator and a stray script) from pushing at once.

Only `DIRECT_DATABASE_URL` may run DDL. The runtime role must stay DML-only: a compromised app server
must not be able to drop a table.

## 5. Verify

```bash
npx prisma migrate diff \
  --from-url "$PRODUCTION_DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script        # must print an empty script: no drift

curl -fsS "https://<domain>/api/health"   # must answer 200
```

Then: log in, open a product, add to cart, complete a **sandbox** payment, confirm the order shows as
paid, request a refund, and confirm the admin panel can decide it. A schema release that breaks
checkout is a failed release even if the diff was empty.

Watch the log drain for 15 minutes for `notification_failed`, `reconcile_failed` and 5xx spikes.

## 5. Arm the scheduler (GitHub Actions ≠ Vercel)

The pending-payment sweep has two schedulers: `.github/workflows/reconcile.yml`
runs hourly at minute 15, and `vercel.json` runs a daily fallback at 03:00.
The workflow authenticates to `POST /api/internal/orders/reconcile-pending`
with a bearer token; the app takes a PostgreSQL advisory lock so overlapping
sweeps cannot both act on an order. The GitHub scheduler needs **two** values
that live in **two different stores**:

| Value         | Where the app reads it | Where the workflow reads it  | Set with                    |
| ------------- | ---------------------- | ---------------------------- | --------------------------- |
| `CRON_SECRET` | Vercel (Production)    | **GitHub repository secret** | `gh secret set CRON_SECRET` |
| `APP_URL`     | Vercel (Production)    | **GitHub repository secret** | `gh secret set APP_URL`     |

Setting `CRON_SECRET` in Vercel does **not** arm the sweep, and the two values must match: if they
drift the workflow gets a `401`, and if the deployment has no secret at all it answers `503`
(`CRON_SECRET_NOT_CONFIGURED`). The values are write-only in both stores, so compare them by
re-writing both from one source rather than by reading them back:

```bash
openssl rand -hex 32 > /tmp/cron-secret          # one 64-char secret, one source of truth
gh secret set CRON_SECRET < /tmp/cron-secret      # what the workflow sends
# and paste the same value into Vercel → Settings → Environment Variables (Production)

gh secret set APP_URL --body "https://avalunashop.vercel.app"
gh secret list                                    # both names must appear
```

`APP_URL` must be an absolute `https://` URL; a value that is present but malformed fails the run
with an explicit message, and so does a `CRON_SECRET` shorter than 16 characters.

**An unset secret does not fail the run.** GitHub Actions cannot distinguish a secret that was never
created from one set to an empty string — both arrive in the job as empty — so an unarmed hourly
sweep is reported as a *warning* plus a job-summary note, and the job exits `0`. That is deliberate:

- the Vercel cron in `vercel.json` sweeps the same orders daily, so the shop is covered either way;
- failing the job every hour reported a healthy shop as an outage and buried the real
  `reconcile_completed` signal under a stream of red runs;
- the run is a warning, never a green "all good", so "armed" vs "not armed" stays unambiguous.

The cost of the trade-off: a typo that empties a previously working secret now shows up as a warning
rather than a failure. The job summary names it, and step 5 below is what actually proves the sweep
reached the app.

**Verify it actually ran** — a green workflow is not proof the sweep reached the app:

1. `gh run list --workflow=reconcile.yml --limit 3` → inspect the most recent
   hourly scheduled run (allow for GitHub scheduling delay); do not expect a run
   every 15 minutes. A sandbox-only direct API call can be checked immediately;
   this workflow uses repository-wide secrets and must not be repointed casually.
2. The step log shows `HTTP 200` followed by a `reconcile_completed` JSON line.
3. The Vercel log drain shows the same `reconcile_completed` line at the same timestamp.

If the workflow reports `HTTP 401`, the two secrets differ. If it reports `503`, the deployment has
none. If it reports `000`, `APP_URL` is wrong or the deployment is down.

## 6. Roll back

The code rolls back instantly (redeploy the previous deployment). The **schema usually does not** —
plan the data side first, because a `db push` rollback can drop rows written after the release.

```bash
# Fastest safe rollback for an additive release: revert the code, leave the schema
# (extra nullable columns are harmless to the previous version).
git revert --no-edit <release-commit> && git push
```

For a destructive release, restore from the step 3 dump:

```bash
createdb avalunashop_rollback
pg_restore --no-owner --no-acl --dbname=avalunashop_rollback "avalunashop-$STAMP.dump"
# Point DATABASE_URL at the restored database, verify, then swap names — never
# restore over the live database while the app is running.
```

Rehearse this quarterly against a copy of production. A restore procedure that has never been run is
not a rollback plan.

## 7. After the release

- Record the release in the team log: schema diff, backup filename, who ran what, verification result.
- If the diff was empty, say so — that is a useful fact.
- Delete staging databases created for the test; keep the production dump per the retention policy.


---

# Phase-one release supplement

No command in this document is deployment authorization. Production schema and
customer data were not changed during phase-one implementation.

## Category sibling-title change (PostgreSQL 15+)

1. Agree a maintenance window and obtain explicit approval, a tested database
   backup/restore point, the deployed code version, and a schema-only dump.
2. In a disposable staging clone, inspect Prisma's schema diff. Do not accept
   unrelated drops, type rewrites, or `--accept-data-loss` automatically. This
   repository uses reviewed `db:push`, not Prisma migrations.
3. Preflight:
   ```sql
   SHOW server_version_num;
   SELECT "parentId", title, count(*) FROM "Category"
   GROUP BY "parentId", title HAVING count(*) > 1;
   SELECT title, count(*) FROM "Category" GROUP BY title HAVING count(*) > 1;
   ```
   The first duplicate query must return zero rows. Never silently rename,
   delete, or reparent categories. Review ambiguous legacy title bookmarks:
   use category IDs in new links; ambiguous titles now return no results.
4. Pause category writes. Review and apply
   `docs/release-sql/category-sibling-titles.sql` in staging first. It creates
   the stronger sibling index **before** removing global title uniqueness.
   Root uniqueness requires `NULLS NOT DISTINCT`; Prisma's composite unique
   declaration alone is insufficient. The SQL is intentionally outside
   `prisma/sql` so automatic release scripts do not apply it.
5. Inspect `pg_indexes` and `pg_constraint`: the sibling index must be unique,
   valid, and have `NULLS NOT DISTINCT`. The release script first creates a
   separate strict guard index, then replaces the old nullable composite index
   or constraint inside the transaction; it does not trust `IF NOT EXISTS`. After any later `db:push`, repeat this inspection; stop if
   Prisma proposes replacing it with ordinary nullable uniqueness.
6. On disposable staging data verify: same title under two different parents
   succeeds; duplicate under one parent or two roots fails; moving a category
   into a conflicting parent fails without partial updates. Tests cover these
   rules using PostgreSQL-compatible PGlite, not production PostgreSQL.
7. Release code only after the index gate. Confirm quick-create, create/edit,
   listing filters, and cache eviction after category/menu/product writes.
   Resume writes only after acceptance. Never run this acceptance by making
   test orders, OTPs, payments, or synthetic records on production.

### Rollback

Before reverting the code/schema, inspect global duplicate titles. If none,
restore the global unique index before removing sibling uniqueness. If titles
now repeat in different branches, **do not** restore global uniqueness or
silently modify data. Keep the compatible code/index, or restore the approved
backup during maintenance with an explicit data-loss assessment. A code-only
rollback cannot safely recreate the former global constraint in that state.

## Cache and connection gates

Catalog categories: 60s tagged cache; category menu settings: 60s with a dedicated
tag; discovery counts: 30s catalog-tagged cache. Admin writes invalidate these
tags immediately. Unit tests simulate tag eviction; they are not proof of
multi-instance/CDN propagation. Confirm a second request sees saved changes in
staging, including a second instance if applicable. Keep database pool size
within provider limits (`DATABASE_POOL_MAX` is per process); use the provider's
pooled URL, never browser-facing localhost URLs.

## Phase-one acceptance

- Desktop and mobile: deep category breadcrumbs, all roots beyond nine,
  independent four-product leaf previews, empty categories, more/less and search.
- Brand checkboxes combine as OR, category and other filters as AND; navigation,
  refresh and back restore selections. Changing brands resets page, retaining
  search, category, sort and numeric/attribute filters.
- Contextual category counts exclude only category selection; brand counts
  exclude only brand selection. Each product counts once in a category ancestor.
- Catalog count reads use batches of 500 memberships and 30-second caching.
  Cold work remains O(matching products × category depth); measure representative
  catalog sizes and concurrent distinct filter combinations before release.
  This is bounded-memory processing, **not** a claim of constant-cost queries.
- Cart consumers share parent state; the login/cart merge is exercised in phase 2 below.
- Blog reads at most 25 rows per page, renders 24, stable createdAt/slug ordering.
- Run application/test typechecks, changed-file lint, unit suite, Tailwind check,
  production build, then isolated browser acceptance. Coverage thresholds stay
  unchanged. Record environmental blockers rather than claiming a green gate.


## Phase-two login/cart merge acceptance

The disposable PostgreSQL E2E suite (`npm run test:e2e`, section 16 of
`tests/e2e.mjs`) exercises real OTP issuance and verification over HTTP after
logout, not a mocked merge handler. It seeds two units in the account cart,
sends two guest lines totalling three units and checks that the authenticated
cart contains five. It also verifies that a rejected OTP cannot merge or issue
a session, a consumed OTP cannot merge again, and an unknown product, malformed
quantity and available-but-DRAFT product cannot enter the signed-in cart.
`tests/unit/ui/login-forms.test.tsx` and `tests/unit/digikala/auth-drawer.test.tsx`
cover the client-side hand-off and clearing localStorage only on successful
verification. These unit tests do not replace a real browser test of navigation
and storage; that remains a separate staging/browser acceptance check.

Run against a **throwaway database only** using the E2E environment documented
above; the fixture inserts and deletes rows. Do not run this suite on staging
or production data. A green CI run proves the HTTP/database path, not that a
real email/SMS arrived or that a device browser navigated correctly.

## Optional shared cache for self-hosted replicas

Vercel uses its native distributed cache; leave `NEXT_SHARED_CACHE_DIR` unset
there. For self-hosted replicas, the built-in process-local tag manifest alone
is not a cross-process invalidation solution. Set `NEXT_SHARED_CACHE_DIR` to an
**absolute shared mounted directory at build and runtime** for every replica.
`next.config.js` then enables `scripts/shared-cache-handler.mjs` and disables
Next's in-process cache. Do not point different replicas at separate local disks.
The mount must support atomic rename and replicas must use synchronized clocks.
Treat this directory as trusted server data, not user-upload storage. Manage
capacity/retention with the hosting platform; do not delete it during active
writes. This adapter is optional, not a replacement for Vercel/CDN validation.

The handler hashes cache/tag filenames, uses atomic writes and checks persisted
tag invalidations on each read. The phase-one acceptance suite warms a second
independent Next process, changes a category through the authenticated API, and
asserts that both processes observe the updated title on their next request.

### Repeatable disposable phase-one acceptance

After provisioning the repository schema in a **disposable local PostgreSQL 15+**,
build with the local database URL and (for the two-process test) the same shared
cache directory. Then run the normal E2E suite and:

```sh
TEST_DISPOSABLE_DB=1 \
DATABASE_URL=postgresql://shop:shop@127.0.0.1:5432/avalunashop \
NEXT_SHARED_CACHE_DIR=/absolute/shared/test-cache \
npm run test:phase-one
```

This suite writes fixture users/categories/products and applies the reviewed
manual SQL **only to that disposable database**. It refuses non-loopback URLs
and requires an explicit disposable flag. Use a new database for each complete
acceptance run. It rehearses release and rollback in an isolated test schema,
checks real HTTP cache invalidation, and records timings for 10,000 matching
products and the exact production LATERAL preview SQL. The ignored machine
report is `artifacts/phase-one-acceptance.json`. CI runs it after E2E against its
throwaway PostgreSQL service; it does not execute the manual release SQL on a
production deployment. Neither this test nor a green CI authorizes live writes.

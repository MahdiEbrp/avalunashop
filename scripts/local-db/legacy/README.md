# Historical local-only helpers

These were formerly root-level `apply-ddl.mjs` and `apply-sql.mjs`. No tracked
runtime/build references were found before moving them. They still target only
the hard-coded disposable localhost database; they are not release commands.
Run from the repository root if reproducing the historical attribute-groups
experiment. Current setup is documented in `scripts/local-db/README.md`.
The generated root `tmp-ddl.sql` was removed; regenerate DDL using
`node scripts/local-db/ddl-from-schema.mjs` instead of retaining stale SQL.

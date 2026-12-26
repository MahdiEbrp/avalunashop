import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-26-product-slug-seo.sql` against real
 * PostgreSQL (PGlite), starting from deliberately dirty data per AGENTS.md:
 * the file re-runs on every deploy against the live catalogue, so it must
 * repair before it constrains and applying it twice must be a no-op.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-26-product-slug-seo.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('product slug + SEO migration', () => {
   it('adds the columns to a pre-slug catalogue, idempotently, keeping rows NULL', async () => {
      const db = new PGlite()
      await db.query(
         'CREATE TABLE "Product" (id text PRIMARY KEY, title text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now())'
      )
      await db.query(
         `INSERT INTO "Product" (id, title) VALUES ('p1', 'کفش'), ('p2', 'کفش')`
      )

      await apply(db)
      await apply(db)

      /* Existing rows keep NULL slug/seo: the storefront falls back to the
         title-derived URL they already have, and a unique index permits
         any number of NULLs. */
      const rows = await db.query<{
         id: string
         slug: string | null
         seoTitle: string | null
         seoDescription: string | null
      }>(
         'SELECT id, slug, "seoTitle", "seoDescription" FROM "Product" ORDER BY id'
      )
      expect(rows.rows).toEqual([
         { id: 'p1', slug: null, seoTitle: null, seoDescription: null },
         { id: 'p2', slug: null, seoTitle: null, seoDescription: null },
      ])

      await db.query(
         `UPDATE "Product" SET slug = 'shoe', "seoTitle" = 'خرید کفش' WHERE id = 'p1'`
      )
      await expect(
         db.query(`UPDATE "Product" SET slug = 'shoe' WHERE id = 'p2'`)
      ).rejects.toThrow()
      await db.close()
   })

   it('repairs duplicate and empty slugs before creating the unique index', async () => {
      const db = new PGlite()
      /* A partial earlier attempt already created the column, with the
         duplicates a unique index would choke on. */
      await db.query(
         'CREATE TABLE "Product" (id text PRIMARY KEY, title text NOT NULL, slug text, "createdAt" timestamptz NOT NULL)'
      )
      await db.query(
         `INSERT INTO "Product" (id, title, slug, "createdAt") VALUES
            ('newer', 'کفش', 'shoe', '2026-12-02T00:00:00Z'),
            ('older', 'کفش', 'shoe', '2026-12-01T00:00:00Z'),
            ('empty', 'کیف', '', '2026-12-01T00:00:00Z'),
            ('unset', 'کیف', NULL, '2026-12-01T00:00:00Z')`
      )

      await apply(db)
      await apply(db)

      const rows = await db.query<{ id: string; slug: string | null }>(
         'SELECT id, slug FROM "Product" ORDER BY id'
      )
      /* The oldest row keeps the slug (its URL was indexed first); the
         duplicate and the empty string return to the NULL fallback. */
      expect(rows.rows).toEqual([
         { id: 'empty', slug: null },
         { id: 'newer', slug: null },
         { id: 'older', slug: 'shoe' },
         { id: 'unset', slug: null },
      ])

      const indexes = await db.query<{ indexname: string }>(
         `SELECT indexname FROM pg_indexes WHERE tablename = 'Product' AND indexname = 'Product_slug_key'`
      )
      expect(indexes.rows).toEqual([{ indexname: 'Product_slug_key' }])
      await db.close()
   })
})

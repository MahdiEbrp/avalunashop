import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-29-category-brand-seo.sql` against real
 * PostgreSQL (PGlite): the file re-runs on every deploy against the live
 * catalogue, so applying it twice must be a no-op and existing rows keep
 * NULL overrides (the title/description fallback state).
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-29-category-brand-seo.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('category + brand SEO migration', () => {
   it('adds the columns idempotently, keeping existing rows NULL', async () => {
      const db = new PGlite()
      await db.query(
         'CREATE TABLE "Category" (id text PRIMARY KEY, title text NOT NULL)'
      )
      await db.query(
         'CREATE TABLE "Brand" (id text PRIMARY KEY, title text NOT NULL)'
      )
      await db.query(`INSERT INTO "Category" VALUES ('c1', 'جوراب')`)
      await db.query(`INSERT INTO "Brand" VALUES ('b1', 'آوالونا')`)

      await apply(db)
      await apply(db)

      const categories = await db.query<{
         seoTitle: string | null
         seoDescription: string | null
      }>('SELECT "seoTitle", "seoDescription" FROM "Category"')
      expect(categories.rows).toEqual([
         { seoTitle: null, seoDescription: null },
      ])
      const brands = await db.query<{
         seoTitle: string | null
         seoDescription: string | null
      }>('SELECT "seoTitle", "seoDescription" FROM "Brand"')
      expect(brands.rows).toEqual([{ seoTitle: null, seoDescription: null }])

      await db.query(
         `UPDATE "Category" SET "seoTitle" = 'خرید جوراب' WHERE id = 'c1'`
      )
      await db.close()
   })
})

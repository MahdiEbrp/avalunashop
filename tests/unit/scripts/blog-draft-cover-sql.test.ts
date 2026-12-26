import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-26-blog-draft-cover.sql` against real
 * PostgreSQL: a draft must be storable without a cover image or excerpt,
 * and the file re-runs on every deploy, so applying it twice must work.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-26-blog-draft-cover.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('blog draft cover migration', () => {
   it('drops NOT NULL from image and description, idempotently', async () => {
      const db = new PGlite()
      await db.query(
         'CREATE TABLE "Blog" (slug text PRIMARY KEY, image text NOT NULL, description text NOT NULL)'
      )
      await apply(db)
      await apply(db)
      await db.query(
         'INSERT INTO "Blog" (slug, image, description) VALUES ($1, NULL, NULL)',
         ['draft-without-cover']
      )
      const rows = await db.query<{ slug: string }>('SELECT slug FROM "Blog"')
      expect(rows.rows).toEqual([{ slug: 'draft-without-cover' }])
      await db.close()
   })
})

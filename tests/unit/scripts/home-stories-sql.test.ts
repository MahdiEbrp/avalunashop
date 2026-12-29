import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-29-home-stories.sql` against real PostgreSQL
 * (PGlite): the file re-runs on every deploy, so applying it twice must be
 * a no-op, and the defaults must match what `db push` from `schema.prisma`
 * would create (sortOrder 0, isActive true, createdAt stamped by the
 * database, updatedAt supplied by Prisma).
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-29-home-stories.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('home stories migration', () => {
   it('creates the Story table idempotently with schema defaults', async () => {
      const db = new PGlite()

      await apply(db)
      await apply(db)

      await db.query(
         `INSERT INTO "Story" ("id", "caption", "image", "updatedAt")
          VALUES ('s1', 'کالکشن جدید', '/story.png', CURRENT_TIMESTAMP)`
      )
      const rows = await db.query<{
         caption: string
         linkUrl: string | null
         linkLabel: string | null
         sortOrder: number
         isActive: boolean
         startsAt: string | null
         endsAt: string | null
         createdAt: string
      }>(
         'SELECT "caption", "linkUrl", "linkLabel", "sortOrder", "isActive", "startsAt", "endsAt", "createdAt" FROM "Story"'
      )
      expect(rows.rows).toHaveLength(1)
      expect(rows.rows[0]).toMatchObject({
         caption: 'کالکشن جدید',
         linkUrl: null,
         linkLabel: null,
         sortOrder: 0,
         isActive: true,
         startsAt: null,
         endsAt: null,
      })
      expect(rows.rows[0].createdAt).toBeTruthy()

      /* The primary key is the cuid Prisma generates client-side. */
      await expect(
         db.query(
            `INSERT INTO "Story" ("id", "caption", "image", "updatedAt")
             VALUES ('s1', 'تکراری', '/story.png', CURRENT_TIMESTAMP)`
         )
      ).rejects.toThrow()

      await db.close()
   })
})

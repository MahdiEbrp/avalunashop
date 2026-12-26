import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes the CustomIcon migration against real PostgreSQL, twice —
 * the deploy re-runs the whole `prisma/sql/` directory every time.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-26-custom-icons.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('CustomIcon migration', () => {
   it('creates the table idempotently and stores an icon', async () => {
      const db = new PGlite()
      await apply(db)
      await apply(db)
      await db.query(
         `INSERT INTO "CustomIcon" ("id", "name", "svg", "bytes", "updatedAt")
          VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
         ['clx123456789', 'logo', '<svg viewBox="0 0 24 24"/>', 27]
      )
      const rows = await db.query<{ name: string; viewBox: string }>(
         `SELECT "name", "viewBox" FROM "CustomIcon"`
      )
      expect(rows.rows).toEqual([{ name: 'logo', viewBox: '0 0 24 24' }])
      await db.close()
   })
})

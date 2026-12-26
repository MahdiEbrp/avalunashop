import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes the seller/warehouse role seed against real PostgreSQL, twice:
 * existing installs gain the two rows, redeploys change nothing, and an
 * operator-renamed label survives.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')
const MIGRATION = `${SQL_DIR}/2026-12-26-seller-warehouse-roles.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('seller/warehouse roles seed', () => {
   it('inserts both roles idempotently and preserves edits', async () => {
      const db = new PGlite()
      await db.query(
         'CREATE TABLE "Role" (id text PRIMARY KEY, "labelKey" text NOT NULL, rank int NOT NULL, "isSystem" boolean NOT NULL DEFAULT false, "createdAt" timestamptz NOT NULL DEFAULT now())'
      )
      await apply(db)
      await db.query('UPDATE "Role" SET "labelKey" = $1 WHERE id = $2', [
         'custom.seller',
         'seller',
      ])
      await apply(db)
      const rows = await db.query<{
         id: string
         labelKey: string
         rank: number
      }>('SELECT id, "labelKey", rank FROM "Role" ORDER BY rank DESC')
      expect(rows.rows).toEqual([
         { id: 'seller', labelKey: 'custom.seller', rank: 70 },
         { id: 'warehouse', labelKey: 'adminUsers.role_warehouse', rank: 50 },
      ])
      await db.close()
   })

   it('is a no-op before the Role table exists', async () => {
      const db = new PGlite()
      await apply(db)
      await db.close()
   })
})

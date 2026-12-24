import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'

const MIGRATION = `${SQL_DIR}/2026-12-19-browser-mutation-receipts.sql`

it('creates a persistent unique mutation receipt table and re-applies safely', async () => {
   const db = new PGlite()
   try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed repository migration path
      const sql = await readFile(MIGRATION, 'utf8')
      await db.exec(sql)
      await db.exec(sql)
      await db.query(
         `INSERT INTO "BrowserMutationReceipt" ("id", "status") VALUES ($1, $2)`,
         ['same-operation', 'SUCCEEDED']
      )
      await expect(
         db.query(
            `INSERT INTO "BrowserMutationReceipt" ("id", "status") VALUES ($1, $2)`,
            ['same-operation', 'PENDING']
         )
      ).rejects.toThrow()
      const { rows } = await db.query<{ status: string }>(
         `SELECT "status" FROM "BrowserMutationReceipt" WHERE "id" = $1`,
         ['same-operation']
      )
      expect(rows).toEqual([{ status: 'SUCCEEDED' }])
   } finally {
      await db.close()
   }
})

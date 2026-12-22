import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'

const MIGRATION = `${SQL_DIR}/2026-12-19-order-request-hash.sql`

it('adds a nullable fingerprint without changing legacy orders and can run twice', async () => {
   const db = new PGlite()
   try {
      await db.exec(`CREATE TABLE "Order" ("id" TEXT PRIMARY KEY, "idempotencyKey" TEXT);
         INSERT INTO "Order" VALUES ('legacy', 'legacy-checkout-key');`)
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed repository migration path
      const sql = await readFile(MIGRATION, 'utf8')
      await db.exec(sql)
      await db.exec(sql)
      const { rows } = await db.query<{
         id: string
         requestHash: string | null
      }>(`SELECT "id", "requestHash" FROM "Order"`)
      expect(rows).toEqual([{ id: 'legacy', requestHash: null }])
      await db.query(
         `INSERT INTO "Order" ("id", "idempotencyKey", "requestHash") VALUES ($1, $2, $3)`,
         ['new', 'new-checkout-key', 'fingerprint']
      )
      const result = await db.query<{ requestHash: string }>(
         `SELECT "requestHash" FROM "Order" WHERE "id" = $1`,
         ['new']
      )
      expect(result.rows[0].requestHash).toBe('fingerprint')
   } finally {
      await db.close()
   }
})

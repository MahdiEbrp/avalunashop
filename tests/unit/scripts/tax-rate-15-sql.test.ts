import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `2026-12-28-tax-rate-15.sql` against real PostgreSQL (PGlite),
 * the way the deploy runs it — on every deploy. The properties that matter:
 * the old 9% default becomes 15%, a missing row is created at 15%, and a
 * rate an operator deliberately chose is never clobbered by a redeploy.
 */

// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from SQL_DIR
const readRepoFile = (path: string) => readFile(path, 'utf8')

const BASE_TABLES = `
CREATE TABLE "StoreSetting" (
  "id" TEXT PRIMARY KEY,
  "taxEnabled" BOOLEAN NOT NULL DEFAULT true,
  "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0.09,
  "taxLabel" TEXT NOT NULL DEFAULT 'مالیات بر ارزش افزوده',
  "currency" TEXT NOT NULL DEFAULT 'IRT',
  "updatedAt" TIMESTAMP NOT NULL
);
CREATE TABLE "TaxRate" (
  "id" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "rate" DOUBLE PRECISION NOT NULL,
  "appliesToShipping" BOOLEAN NOT NULL DEFAULT true,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "priority" INT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL
);
`

async function migrated(seed: string) {
   const db = new PGlite()
   await db.exec(BASE_TABLES)
   if (seed) await db.exec(seed)
   const sql = await readRepoFile(`${SQL_DIR}/2026-12-28-tax-rate-15.sql`)
   for (const statement of splitStatements(sql)) {
      await db.exec(statement)
   }
   return db
}

async function storeRate(db: PGlite) {
   const rows = await db.query<{ taxRate: number }>(
      `SELECT "taxRate" FROM "StoreSetting" WHERE "id" = 'default'`
   )
   return rows.rows[0]?.taxRate
}

describe('2026-12-28-tax-rate-15.sql', () => {
   it('creates the settings row at 15% and seeds the tax list', async () => {
      const db = await migrated('')
      expect(await storeRate(db)).toBeCloseTo(0.15)
      const rates = await db.query<{ rate: number; title: string }>(
         `SELECT "rate", "title" FROM "TaxRate"`
      )
      expect(rates.rows).toHaveLength(1)
      expect(rates.rows[0].rate).toBeCloseTo(0.15)
      await db.close()
   })

   it('moves a row still on the old 9% default to 15%', async () => {
      const db = await migrated(`
         INSERT INTO "StoreSetting" ("id", "taxRate", "updatedAt")
         VALUES ('default', 0.09, NOW());
         INSERT INTO "TaxRate" ("id", "title", "rate", "createdAt", "updatedAt")
         VALUES ('r1', 'مالیات بر ارزش افزوده', 0.09, NOW(), NOW());
      `)
      expect(await storeRate(db)).toBeCloseTo(0.15)
      const rates = await db.query<{ rate: number }>(
         `SELECT "rate" FROM "TaxRate" WHERE "id" = 'r1'`
      )
      expect(rates.rows[0].rate).toBeCloseTo(0.15)
      await db.close()
   })

   it('never clobbers a deliberately custom rate, even on redeploy', async () => {
      const db = await migrated(`
         INSERT INTO "StoreSetting" ("id", "taxRate", "updatedAt")
         VALUES ('default', 0.1, NOW());
         INSERT INTO "TaxRate" ("id", "title", "rate", "createdAt", "updatedAt")
         VALUES ('r1', 'نرخ سفارشی', 0.1, NOW(), NOW());
      `)
      expect(await storeRate(db)).toBeCloseTo(0.1)
      /* Second deploy: the whole file runs again. */
      const sql = await readRepoFile(`${SQL_DIR}/2026-12-28-tax-rate-15.sql`)
      for (const statement of splitStatements(sql)) {
         await db.exec(statement)
      }
      expect(await storeRate(db)).toBeCloseTo(0.1)
      const rates = await db.query<{ rate: number }>(
         `SELECT "rate" FROM "TaxRate"`
      )
      expect(rates.rows).toHaveLength(1)
      expect(rates.rows[0].rate).toBeCloseTo(0.1)
      await db.close()
   })
})

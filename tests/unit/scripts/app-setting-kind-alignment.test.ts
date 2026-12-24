import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { splitStatements } from '../../../scripts/split-sql.mjs'

const MIGRATION = 'prisma/sql/2026-12-15-align-app-setting-kind.sql'

const readMigration = () => readFile(MIGRATION, 'utf8')

async function apply(db: PGlite) {
   const statements = splitStatements(await readMigration())
   for (const statement of statements) await db.query(statement)
   return statements.length
}

describe('AppSetting.kind schema alignment migration', () => {
   let db: PGlite

   beforeEach(async () => {
      db = new PGlite()
      await db.query(`
         CREATE TABLE "AppSetting" (
            "id" TEXT PRIMARY KEY,
            "key" TEXT NOT NULL,
            "kind" TEXT NOT NULL DEFAULT 'Setting'
         )
      `)
      await db.query(`
         INSERT INTO "AppSetting" ("id", "key", "kind") VALUES
            ('setting-1', 'store-name', 'Setting'),
            ('secret-1', 'gateway-key', 'Secret')
      `)
   })

   afterEach(async () => {
      await db.close()
   })

   it('converts the text column in place, keeps values, and can be reapplied', async () => {
      const firstRun = await apply(db)
      const secondRun = await apply(db)

      expect(firstRun).toBe(2)
      expect(secondRun).toBe(firstRun)

      const column = await db.query<{
         data_type: string
         udt_name: string
         column_default: string | null
      }>(`SELECT data_type, udt_name, column_default
            FROM information_schema.columns
           WHERE table_name = 'AppSetting' AND column_name = 'kind'`)
      expect(column.rows).toEqual([
         {
            data_type: 'USER-DEFINED',
            udt_name: 'AppSettingKind',
            column_default: '\'Setting\'::"AppSettingKind"',
         },
      ])

      const rows = await db.query<{ id: string; kind: string }>(
         `SELECT "id", "kind"::text AS "kind" FROM "AppSetting" ORDER BY "id"`
      )
      expect(rows.rows).toEqual([
         { id: 'secret-1', kind: 'Secret' },
         { id: 'setting-1', kind: 'Setting' },
      ])
   })

   it('fails closed on an unsupported value without deleting the row', async () => {
      await db.query(
         `INSERT INTO "AppSetting" ("id", "key", "kind") VALUES ('bad', 'bad-kind', 'Unknown')`
      )

      await expect(apply(db)).rejects.toThrow()

      const rows = await db.query<{ id: string; kind: string }>(
         `SELECT "id", "kind" FROM "AppSetting" WHERE "id" = 'bad'`
      )
      expect(rows.rows).toEqual([{ id: 'bad', kind: 'Unknown' }])
   })
})

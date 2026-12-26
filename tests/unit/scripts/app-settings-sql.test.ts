import { readFile } from 'node:fs/promises'

import { PGlite } from '@electric-sql/pglite'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-13-app-secrets.sql` against real PostgreSQL.
 *
 * The rule that matters here is not in the TypeScript: a secret must never be
 * storable in the readable column, and that is a CHECK constraint. Reading the
 * file as text would pin the wording and miss the behaviour, so this suite
 * applies the migration, re-applies it (the build runs the whole set on every
 * deploy), and then tries to write rows the screen must not be able to produce.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-13-app-secrets.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   const statements = splitStatements(sql)
   for (const statement of statements) await db.query(statement)
   return statements.length
}

/* Returns the query's promise rather than awaiting it: the wrapper exists to
   quote identifiers, and an `async` body with no `await` is a lint error for
   good reason — it hides a rejected promise behind a resolved one. */
const insert = (db: PGlite, columns: Record<string, string | boolean>) => {
   const names = Object.keys(columns)
   const quoted = names.map((name) => `"${name}"`).join(',')
   const placeholders = names.map((_, index) => `$${index + 1}`).join(',')

   return db.query(
      `INSERT INTO "AppSetting" (${quoted}) VALUES (${placeholders})`,
      Object.values(columns)
   )
}

const base = { id: 'row-1', key: 'store-name', updatedAt: '2026-12-13T00:00:00Z' }

describe('AppSetting migration', () => {
   let db: PGlite

   /* `new PGlite()` is synchronous in this version; an `async` wrapper would
      just defer the same work and hide a failure behind a resolved promise. */
   beforeEach(() => {
      db = new PGlite()
   })

   afterEach(async () => {
      await db.close()
   })

   it('applies, and a second run changes nothing', async () => {
      const first = await apply(db)
      const second = await apply(db)

      expect(first).toBeGreaterThan(0)
      expect(second).toBe(first)

      const columns = await db.query<{ column_name: string }>(
         `SELECT column_name FROM information_schema.columns
           WHERE table_name = 'AppSetting' ORDER BY ordinal_position`
      )
      expect(columns.rows.map((row) => row.column_name)).toEqual([
         'id',
         'key',
         'label',
         'group',
         'kind',
         'value',
         'valueEncrypted',
         'valueUpdatedAt',
         'isActive',
         'isSystem',
         'updatedBy',
         'createdAt',
         'updatedAt',
      ])
   })

   it('repairs rows written before the constraint existed', async () => {
      /* The production shape that failed a deploy: declared secrets sealed
         into `valueEncrypted` but labelled `Setting`, on a table created
         before the CHECK existed. The other dirty shapes ride along so the
         repair order is pinned, not just the one that bit. */
      await db.query(`CREATE TABLE "AppSetting" (
         "id" TEXT NOT NULL PRIMARY KEY,
         "key" TEXT NOT NULL,
         "label" TEXT,
         "group" TEXT NOT NULL DEFAULT 'general',
         "kind" TEXT NOT NULL DEFAULT 'Setting',
         "value" TEXT,
         "valueEncrypted" TEXT,
         "valueUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         "isActive" BOOLEAN NOT NULL DEFAULT true,
         "isSystem" BOOLEAN NOT NULL DEFAULT false,
         "updatedBy" TEXT,
         "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         "updatedAt" TIMESTAMP(3) NOT NULL
      )`)
      await insert(db, {
         id: 'row-1',
         key: 'smtp-password',
         updatedAt: base.updatedAt,
         kind: 'Setting',
         valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
      })
      await insert(db, {
         id: 'row-2',
         key: 'both-secret',
         updatedAt: base.updatedAt,
         kind: 'Secret',
         value: 'plain-copy',
         valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
      })
      await insert(db, {
         id: 'row-3',
         key: 'both-setting',
         updatedAt: base.updatedAt,
         kind: 'Setting',
         value: 'plain',
         valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
      })
      await insert(db, {
         id: 'row-4',
         key: 'unset',
         updatedAt: base.updatedAt,
         kind: 'Setting',
      })

      await apply(db)
      /* Re-running is the every-deploy case and must stay a no-op. */
      await apply(db)

      const rows = await db.query<{
         key: string
         kind: string
         value: string | null
         valueEncrypted: string | null
      }>(
         `SELECT key, kind, value, "valueEncrypted" FROM "AppSetting" ORDER BY key`
      )
      expect(rows.rows).toEqual([
         {
            key: 'both-secret',
            kind: 'Secret',
            value: null,
            valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
         },
         {
            key: 'both-setting',
            kind: 'Setting',
            value: 'plain',
            valueEncrypted: null,
         },
         {
            key: 'smtp-password',
            kind: 'Secret',
            value: null,
            valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
         },
      ])
   })

   it('still refuses a plaintext-only secret instead of repairing it away', async () => {
      await db.query(`CREATE TABLE "AppSetting" (
         "id" TEXT NOT NULL PRIMARY KEY,
         "key" TEXT NOT NULL,
         "label" TEXT,
         "group" TEXT NOT NULL DEFAULT 'general',
         "kind" TEXT NOT NULL DEFAULT 'Setting',
         "value" TEXT,
         "valueEncrypted" TEXT,
         "valueUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         "isActive" BOOLEAN NOT NULL DEFAULT true,
         "isSystem" BOOLEAN NOT NULL DEFAULT false,
         "updatedBy" TEXT,
         "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
         "updatedAt" TIMESTAMP(3) NOT NULL
      )`)
      await insert(db, {
         ...base,
         key: 'sms-api-key',
         kind: 'Secret',
         value: 'plain-text-secret',
      })

      /* SQL cannot seal it, and deleting or relabelling a credential
         silently is worse than a deploy that fails naming the problem. */
      await expect(apply(db)).rejects.toThrow(/AppSetting_value_by_kind/)
   })

   it('defaults a setting to the plain kind, active, and not system', async () => {
      await apply(db)
      await insert(db, { ...base, value: 'فروشگاه من' })

      const row = await db.query<{
         kind: string
         isActive: boolean
         isSystem: boolean
         group: string
      }>(`SELECT kind, "isActive", "isSystem", "group" FROM "AppSetting"`)

      expect(row.rows[0]).toEqual({
         kind: 'Setting',
         isActive: true,
         isSystem: false,
         group: 'general',
      })
   })

   it('accepts a sealed secret and refuses a plaintext one', async () => {
      await apply(db)

      /* The shape the API writes for a secret: ciphertext, no plaintext. */
      await insert(db, {
         ...base,
         kind: 'Secret',
         key: 'smtp-password',
         valueEncrypted: 'v2.aXY=.dGFn.Y2lwaGVy',
      })

      /* A bug that put the value in the readable column must not commit. */
      await expect(
         insert(db, {
            id: 'row-2',
            key: 'sms-api-key',
            updatedAt: base.updatedAt,
            kind: 'Secret',
            value: 'plain-text-secret',
         })
      ).rejects.toThrow(/AppSetting_value_by_kind/)
   })

   it('refuses a row that carries both a plaintext and a ciphertext', async () => {
      await apply(db)

      await expect(
         insert(db, {
            ...base,
            kind: 'Setting',
            value: 'plain',
            valueEncrypted: 'v2.x.y.z',
         })
      ).rejects.toThrow(/AppSetting_value_by_kind/)
   })

   it('refuses a setting that only has a ciphertext', async () => {
      await apply(db)

      await expect(
         insert(db, {
            ...base,
            kind: 'Setting',
            valueEncrypted: 'v2.x.y.z',
         })
      ).rejects.toThrow(/AppSetting_value_by_kind/)
   })

   it('enforces one row per key, so a lookup is unambiguous', async () => {
      await apply(db)
      await insert(db, { ...base, value: 'one' })

      await expect(
         insert(db, { ...base, id: 'row-2', value: 'two' })
      ).rejects.toThrow(/AppSetting_key_key|duplicate key/)
   })

   it('keeps a system key marked, which is what blocks deleting it', async () => {
      await apply(db)
      await insert(db, {
         ...base,
         key: 'tabapay-merchant-key',
         value: 'enabled',
         /* A real boolean: PGlite's serializer refuses the string `'true'`. */
         isSystem: true,
      })

      const row = await db.query<{ isSystem: boolean }>(
         `SELECT "isSystem" FROM "AppSetting" WHERE key = 'tabapay-merchant-key'`
      )
      expect(row.rows[0].isSystem).toBe(true)
   })

   it('accepts only the two declared kinds', async () => {
      await apply(db)

      await expect(
         insert(db, { ...base, kind: 'Other', value: 'x' })
      ).rejects.toThrow()
   })
})

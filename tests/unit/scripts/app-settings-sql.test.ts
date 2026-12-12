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

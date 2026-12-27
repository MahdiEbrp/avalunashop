import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { ROOT } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

const MIGRATION = `${ROOT}prisma/sql/2026-12-27-customer-username-password.sql`

// eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed repository migration path
const readMigration = () => readFile(MIGRATION, 'utf8')

describe('customer username + password migration', () => {
   it('adds nullable columns, a unique username index, and re-runs safely', async () => {
      const db = new PGlite()
      try {
         await db.exec(
            'CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "email" TEXT)'
         )
         await db.exec('CREATE TABLE "StoreSetting" ("id" TEXT PRIMARY KEY)')
         await db.query('INSERT INTO "User" ("id", "email") VALUES ($1, $2)', [
            'u1',
            'a@example.com',
         ])
         await db.query('INSERT INTO "User" ("id", "email") VALUES ($1, $2)', [
            'u2',
            'b@example.com',
         ])
         await db.query('INSERT INTO "StoreSetting" ("id") VALUES ($1)', [
            'default',
         ])

         const statements = splitStatements(await readMigration())
         for (const statement of statements) await db.exec(statement)
         /* Second deploy: the whole directory re-runs. */
         for (const statement of statements) await db.exec(statement)

         const users = await db.query<{
            username: string | null
            customerPasswordHash: string | null
         }>(
            'SELECT "username", "customerPasswordHash" FROM "User" ORDER BY "id"'
         )
         /* Existing OTP customers keep NULLs — many of them, so the unique
            index must tolerate that. */
         expect(users.rows).toEqual([
            { username: null, customerPasswordHash: null },
            { username: null, customerPasswordHash: null },
         ])

         const settings = await db.query<{ usernameLoginEnabled: boolean }>(
            'SELECT "usernameLoginEnabled" FROM "StoreSetting"'
         )
         expect(settings.rows).toEqual([{ usernameLoginEnabled: true }])

         await db.exec(
            'UPDATE "User" SET "username" = \'sara.shop\' WHERE "id" = \'u1\''
         )
         await expect(
            db.exec(
               'UPDATE "User" SET "username" = \'sara.shop\' WHERE "id" = \'u2\''
            )
         ).rejects.toThrow()
      } finally {
         await db.close()
      }
   })
})

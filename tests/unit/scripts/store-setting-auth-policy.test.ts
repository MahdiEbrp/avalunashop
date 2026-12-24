import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { ROOT } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

const MIGRATION = `${ROOT}prisma/sql/2026-12-19-store-setting-auth-policy.sql`

// eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed repository migration path
const readMigration = () => readFile(MIGRATION, 'utf8')

describe('StoreSetting auth policy migration', () => {
   it('adds defaults to existing rows, preserves saved settings, and re-runs safely', async () => {
      const db = new PGlite()
      try {
         await db.exec('CREATE TABLE "StoreSetting" ("id" TEXT PRIMARY KEY)')
         await db.query('INSERT INTO "StoreSetting" ("id") VALUES ($1)', [
            'default',
         ])
         const statements = splitStatements(await readMigration())
         for (const statement of statements) await db.exec(statement)

         const initial = await db.query<{
            loginEnabled: boolean
            signupEnabled: boolean
            emailLoginEnabled: boolean
            phoneLoginEnabled: boolean
            authBlockedMessage: string
         }>(
            'SELECT "loginEnabled", "signupEnabled", "emailLoginEnabled", "phoneLoginEnabled", "authBlockedMessage" FROM "StoreSetting"'
         )
         expect(initial.rows).toEqual([
            {
               loginEnabled: true,
               signupEnabled: true,
               emailLoginEnabled: true,
               phoneLoginEnabled: true,
               authBlockedMessage: 'ورود یا ثبت‌نام در حال حاضر غیرفعال است',
            },
         ])

         await db.exec(
            'UPDATE "StoreSetting" SET "loginEnabled" = false, "authBlockedMessage" = \'توقف موقت\''
         )
         for (const statement of statements) await db.exec(statement)
         const saved = await db.query<{
            loginEnabled: boolean
            authBlockedMessage: string
         }>('SELECT "loginEnabled", "authBlockedMessage" FROM "StoreSetting"')
         expect(saved.rows).toEqual([
            { loginEnabled: false, authBlockedMessage: 'توقف موقت' },
         ])
      } finally {
         await db.close()
      }
   })
})

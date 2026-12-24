import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { splitStatements } from '../../../scripts/split-sql.mjs'

const readMigration = () =>
   readFile('prisma/sql/2026-12-04-blog-publication-fields.sql', 'utf8')

async function apply(db: PGlite) {
   const sql = await readMigration()
   const statements = splitStatements(sql)
   for (const statement of statements) await db.query(statement)
   return statements.length
}

describe('Blog publication fields production migration', () => {
   let db: PGlite

   beforeEach(async () => {
      db = new PGlite()
      await db.query(`
         CREATE TABLE "Blog" (
            "slug" TEXT PRIMARY KEY,
            "title" TEXT NOT NULL
         )
      `)
      await db.query(
         `INSERT INTO "Blog" ("slug", "title") VALUES ('legacy', 'Old post')`
      )
   })

   afterEach(async () => {
      await db.close()
   })

   it('adds publication columns idempotently and keeps existing posts published', async () => {
      const firstRun = await apply(db)
      const secondRun = await apply(db)

      expect(firstRun).toBe(2)
      expect(secondRun).toBe(firstRun)

      const columns = await db.query<{
         column_name: string
         data_type: string
         is_nullable: string
         column_default: string | null
      }>(`SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
           WHERE table_name = 'Blog'
             AND column_name IN ('isPublished', 'publishedAt')
           ORDER BY column_name`)

      expect(columns.rows).toEqual([
         {
            column_name: 'isPublished',
            data_type: 'boolean',
            is_nullable: 'NO',
            column_default: 'true',
         },
         {
            column_name: 'publishedAt',
            data_type: 'timestamp without time zone',
            is_nullable: 'YES',
            column_default: null,
         },
      ])

      const legacyPost = await db.query<{
         isPublished: boolean
         publishedAt: Date | null
      }>(
         `SELECT "isPublished", "publishedAt" FROM "Blog" WHERE "slug" = 'legacy'`
      )
      expect(legacyPost.rows).toEqual([
         { isPublished: true, publishedAt: null },
      ])
   })
})

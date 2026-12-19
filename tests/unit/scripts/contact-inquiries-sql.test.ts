import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')
const MIGRATION = `${SQL_DIR}/2026-12-04-contact-inquiries.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   const statements = splitStatements(sql)
   for (const statement of statements) await db.query(statement)
   return statements.length
}

describe('contact inquiry SQL migration', () => {
   let db: PGlite

   beforeEach(() => {
      db = new PGlite()
   })

   afterEach(async () => {
      await db.close()
   })

   it('creates the Prisma-compatible table and is safe to reapply', async () => {
      const firstRunStatements = await apply(db)
      const secondRunStatements = await apply(db)

      expect(firstRunStatements).toBeGreaterThan(0)
      expect(secondRunStatements).toBe(firstRunStatements)

      const columns = await db.query<{
         column_name: string
         data_type: string
         character_maximum_length: number | null
         udt_name: string
      }>(
         `SELECT column_name, data_type, character_maximum_length, udt_name
            FROM information_schema.columns
           WHERE table_name = 'ContactInquiry'
           ORDER BY ordinal_position`
      )

      expect(columns.rows).toEqual([
         {
            column_name: 'id',
            data_type: 'text',
            character_maximum_length: null,
            udt_name: 'text',
         },
         {
            column_name: 'name',
            data_type: 'character varying',
            character_maximum_length: 120,
            udt_name: 'varchar',
         },
         {
            column_name: 'email',
            data_type: 'character varying',
            character_maximum_length: 254,
            udt_name: 'varchar',
         },
         {
            column_name: 'phone',
            data_type: 'character varying',
            character_maximum_length: 20,
            udt_name: 'varchar',
         },
         {
            column_name: 'subject',
            data_type: 'character varying',
            character_maximum_length: 160,
            udt_name: 'varchar',
         },
         {
            column_name: 'message',
            data_type: 'text',
            character_maximum_length: null,
            udt_name: 'text',
         },
         {
            column_name: 'status',
            data_type: 'USER-DEFINED',
            character_maximum_length: null,
            udt_name: 'ContactInquiryStatus',
         },
         {
            column_name: 'createdAt',
            data_type: 'timestamp without time zone',
            character_maximum_length: null,
            udt_name: 'timestamp',
         },
         {
            column_name: 'updatedAt',
            data_type: 'timestamp without time zone',
            character_maximum_length: null,
            udt_name: 'timestamp',
         },
      ])

      const labels = await db.query<{ enumlabel: string }>(
         `SELECT enumlabel FROM pg_enum
            JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
           WHERE pg_type.typname = 'ContactInquiryStatus'
           ORDER BY enumsortorder`
      )
      expect(labels.rows.map(({ enumlabel }) => enumlabel)).toEqual([
         'OPEN',
         'IN_PROGRESS',
         'CLOSED',
      ])

      const indexes = await db.query<{ indexname: string }>(
         `SELECT indexname FROM pg_indexes WHERE tablename = 'ContactInquiry'`
      )
      expect(indexes.rows.map(({ indexname }) => indexname)).toContain(
         'ContactInquiry_status_createdAt_idx'
      )
   })

   it('defaults new submissions to OPEN and accepts nullable contact fields', async () => {
      await apply(db)

      await db.query(
         `INSERT INTO "ContactInquiry" ("id", "name", "subject", "message", "updatedAt")
          VALUES ($1, $2, $3, $4, $5)`,
         [
            'inquiry-1',
            'مینا',
            'پیگیری سفارش',
            'متن پیام',
            '2026-12-04T00:00:00Z',
         ]
      )

      const result = await db.query<{
         status: string
         email: string | null
         phone: string | null
      }>(`SELECT status, email, phone FROM "ContactInquiry" WHERE "id" = $1`, [
         'inquiry-1',
      ])

      expect(result.rows[0]).toEqual({
         status: 'OPEN',
         email: null,
         phone: null,
      })
   })
})

import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { splitStatements } from '../../../scripts/split-sql.mjs'

const readSql = () => readFile('docs/release-sql/media-assets.sql', 'utf8')

async function apply(db: PGlite) {
   const statements = splitStatements(await readSql())
   for (const statement of statements) await db.query(statement)
   return statements.length
}

describe('media asset schema SQL reference', () => {
   let db: PGlite

   beforeEach(async () => {
      db = new PGlite()
      /* deletedAt is a plain timestamp; without pinning the session zone
         the round-trip shifts by the host offset (Asia/Tehran = +03:30). */
      await db.query(`SET TIME ZONE 'UTC'`)
   })

   afterEach(async () => {
      await db.close()
   })

   it('creates the Prisma-compatible enum, table and indexes idempotently', async () => {
      const firstRun = await apply(db)
      const secondRun = await apply(db)

      expect(firstRun).toBeGreaterThan(0)
      expect(secondRun).toBe(firstRun)

      const columns = await db.query<{
         column_name: string
         data_type: string
         is_nullable: string
         column_default: string | null
      }>(
         `SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
           WHERE table_name = 'MediaAsset'
           ORDER BY ordinal_position`
      )
      expect(columns.rows).toEqual([
         {
            column_name: 'id',
            data_type: 'text',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'provider',
            data_type: 'USER-DEFINED',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'url',
            data_type: 'text',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'pathname',
            data_type: 'text',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'name',
            data_type: 'text',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'alt',
            data_type: 'text',
            is_nullable: 'YES',
            column_default: null,
         },
         {
            column_name: 'mime',
            data_type: 'text',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'bytes',
            data_type: 'integer',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'width',
            data_type: 'integer',
            is_nullable: 'YES',
            column_default: null,
         },
         {
            column_name: 'height',
            data_type: 'integer',
            is_nullable: 'YES',
            column_default: null,
         },
         {
            column_name: 'folder',
            data_type: 'text',
            is_nullable: 'YES',
            column_default: null,
         },
         {
            column_name: 'uploadedBy',
            data_type: 'text',
            is_nullable: 'YES',
            column_default: null,
         },
         {
            column_name: 'createdAt',
            data_type: 'timestamp without time zone',
            is_nullable: 'NO',
            column_default: 'CURRENT_TIMESTAMP',
         },
         {
            column_name: 'updatedAt',
            data_type: 'timestamp without time zone',
            is_nullable: 'NO',
            column_default: null,
         },
         {
            column_name: 'deletedAt',
            data_type: 'timestamp without time zone',
            is_nullable: 'YES',
            column_default: null,
         },
      ])

      const enumValues = await db.query<{ enumlabel: string }>(
         `SELECT enumlabel FROM pg_enum
            JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
           WHERE pg_type.typname = 'MediaProvider'
           ORDER BY enumsortorder`
      )
      expect(enumValues.rows.map(({ enumlabel }) => enumlabel)).toEqual([
         'Blob',
         'Cloudinary',
      ])

      const indexes = await db.query<{ indexname: string }>(
         `SELECT indexname FROM pg_indexes WHERE tablename = 'MediaAsset'`
      )
      expect(indexes.rows.map(({ indexname }) => indexname)).toEqual(
         expect.arrayContaining([
            'MediaAsset_pkey',
            'MediaAsset_url_key',
            'MediaAsset_deletedAt_createdAt_idx',
            'MediaAsset_folder_createdAt_idx',
            'MediaAsset_provider_idx',
         ])
      )
   })

   it('accepts either provider, optional metadata and soft-delete timestamps', async () => {
      await apply(db)
      await db.query(
         `INSERT INTO "MediaAsset" ("id", "provider", "url", "pathname", "name", "mime", "bytes", "updatedAt")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8), ($9, $10, $11, $12, $13, $14, $15, $16)`,
         [
            'media-blob',
            'Blob',
            'https://store.public.blob.vercel-storage.com/avalunashop/image.webp',
            'avalunashop/image.webp',
            'تصویر',
            'image/webp',
            1024,
            '2026-12-04T00:00:00Z',
            'media-cloudinary',
            'Cloudinary',
            'https://res.cloudinary.com/shop/image/upload/avalunashop/image.png',
            'avalunashop/image',
            'تصویر دوم',
            'image/png',
            2048,
            '2026-12-04T00:00:00Z',
         ]
      )
      await db.query(
         `UPDATE "MediaAsset" SET "deletedAt" = $1 WHERE "id" = $2`,
         ['2026-12-05T00:00:00Z', 'media-blob']
      )

      const rows = await db.query<{
         provider: string
         name: string
         deletedAt: Date | null
      }>(`SELECT provider, name, "deletedAt" FROM "MediaAsset" ORDER BY id`)
      expect(rows.rows).toEqual([
         {
            provider: 'Blob',
            name: 'تصویر',
            deletedAt: new Date('2026-12-05T00:00:00Z'),
         },
         { provider: 'Cloudinary', name: 'تصویر دوم', deletedAt: null },
      ])
   })

   it('rejects duplicate URLs across asset rows', async () => {
      await apply(db)
      const row = [
         'media-1',
         'Blob',
         'https://store.public.blob.vercel-storage.com/avalunashop/same.webp',
         'avalunashop/same.webp',
         'same.webp',
         'image/webp',
         100,
         '2026-12-04T00:00:00Z',
      ]
      const insert = `INSERT INTO "MediaAsset" ("id", "provider", "url", "pathname", "name", "mime", "bytes", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`
      await db.query(insert, row)
      await expect(
         db.query(insert, ['media-2', ...row.slice(1)])
      ).rejects.toThrow('MediaAsset_url_key')
   })
})

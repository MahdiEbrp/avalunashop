import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes `prisma/sql/2026-12-26-banner-placement-schedule.sql` against
 * real PostgreSQL from dirty data: existing banners land on HERO, an
 * unknown placement and an inverted window are repaired before the CHECKs,
 * and re-applying (every deploy) is a no-op.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative path built from `SQL_DIR`
const readRepoFile = (path: string) => readFile(path, 'utf8')

const MIGRATION = `${SQL_DIR}/2026-12-26-banner-placement-schedule.sql`

const apply = async (db: PGlite) => {
   const sql = await readRepoFile(MIGRATION)
   for (const statement of splitStatements(sql)) await db.query(statement)
}

describe('banner placement migration', () => {
   it('defaults existing banners to HERO and is idempotent', async () => {
      const db = new PGlite()
      await db.query(
         'CREATE TABLE "Banner" (id text PRIMARY KEY, label text NOT NULL, image text NOT NULL, "isActive" boolean NOT NULL DEFAULT true, "sortOrder" int NOT NULL DEFAULT 0)'
      )
      await db.query(
         'INSERT INTO "Banner" (id, label, image) VALUES ($1, $2, $3)',
         ['b1', 'حراج', 'https://cdn.example.com/b1.png']
      )
      await apply(db)
      await apply(db)
      const rows = await db.query<{ placement: string }>(
         'SELECT placement FROM "Banner" WHERE id = $1',
         ['b1']
      )
      expect(rows.rows).toEqual([{ placement: 'HERO' }])
      await db.close()
   })

   it('repairs dirty placement and inverted schedule before constraints', async () => {
      const db = new PGlite()
      await db.query(
         `CREATE TABLE "Banner" (id text PRIMARY KEY, label text NOT NULL, image text NOT NULL,
            "isActive" boolean NOT NULL DEFAULT true, "sortOrder" int NOT NULL DEFAULT 0,
            placement text NOT NULL DEFAULT 'HERO', "startsAt" timestamp, "endsAt" timestamp)`
      )
      await db.query(
         `INSERT INTO "Banner" (id, label, image, placement, "startsAt", "endsAt")
          VALUES ($1, $2, $3, 'SIDEBAR', '2026-12-27', '2026-12-26')`,
         ['b2', 'حراج', 'https://cdn.example.com/b2.png']
      )
      await apply(db)
      const rows = await db.query<{
         placement: string
         endsAt: string | null
      }>('SELECT placement, "endsAt" FROM "Banner" WHERE id = $1', ['b2'])
      expect(rows.rows[0].placement).toBe('HERO')
      expect(rows.rows[0].endsAt).toBeNull()
      await expect(
         db.query(
            'INSERT INTO "Banner" (id, label, image, placement) VALUES ($1, $2, $3, $4)',
            ['b3', 'x', 'https://cdn.example.com/b3.png', 'SIDEBAR']
         )
      ).rejects.toThrow()
      await db.close()
   })
})

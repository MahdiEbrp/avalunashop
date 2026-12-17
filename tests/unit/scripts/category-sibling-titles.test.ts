import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

it('allows equal titles in different branches but rejects duplicate siblings and roots', async () => {
   const db = new PGlite()
   try {
      await db.exec(
         "CREATE TABLE \"Category\" (id text PRIMARY KEY, title text NOT NULL UNIQUE, \"parentId\" text); INSERT INTO \"Category\" VALUES ('a','گوشی',null),('b','رایانه',null),('c','لوازم','a');"
      )
      const sql = readFileSync(
         'docs/release-sql/category-sibling-titles.sql',
         'utf8'
      )
      await db.exec(sql)
      await db.exec(sql)
      await db.exec("INSERT INTO \"Category\" VALUES ('d','لوازم','b')")
      await expect(
         db.exec("INSERT INTO \"Category\" VALUES ('e','لوازم','a')")
      ).rejects.toThrow()
      await expect(
         db.exec("INSERT INTO \"Category\" VALUES ('f','گوشی',null)")
      ).rejects.toThrow()
      await expect(
         db.exec('UPDATE "Category" SET "parentId"=\'a\' WHERE id=\'d\'')
      ).rejects.toThrow()
   } finally {
      await db.close()
   }
})

it('upgrades the nullable composite constraint emitted by Prisma without a root-uniqueness gap', async () => {
   const db = new PGlite()
   try {
      await db.exec('CREATE TABLE "Category" (id text PRIMARY KEY, title text NOT NULL, "parentId" text, CONSTRAINT "Category_parentId_title_key" UNIQUE ("parentId", title));')
      const sql = readFileSync('docs/release-sql/category-sibling-titles.sql', 'utf8')
      await db.exec(sql)
      await db.exec(sql)
      const result = await db.query('SELECT indnullsnotdistinct FROM pg_index WHERE indexrelid=\'"Category_parentId_title_key"\'::regclass')
      expect(result.rows).toEqual([{ indnullsnotdistinct: true }])
      await db.exec("INSERT INTO \"Category\" VALUES ('a','root',null)")
      await expect(db.exec("INSERT INTO \"Category\" VALUES ('b','root',null)")).rejects.toThrow()
   } finally { await db.close() }
})

it('fails closed on dirty duplicate roots and preserves the previous index and all rows', async () => {
   const db = new PGlite()
   try {
      await db.exec('CREATE TABLE "Category" (id text PRIMARY KEY, title text NOT NULL, "parentId" text, CONSTRAINT "Category_parentId_title_key" UNIQUE ("parentId", title)); INSERT INTO "Category" VALUES (\'a\',\'root\',null),(\'b\',\'root\',null);')
      await expect(db.exec(readFileSync('docs/release-sql/category-sibling-titles.sql', 'utf8'))).rejects.toThrow()
      await db.exec('ROLLBACK')
      const count = await db.query('SELECT count(*)::int AS n FROM "Category"')
      expect(count.rows).toEqual([{ n: 2 }])
      const previousIndex = await db.query('SELECT indnullsnotdistinct FROM pg_index WHERE indexrelid=\'"Category_parentId_title_key"\'::regclass')
      expect(previousIndex.rows).toEqual([{ indnullsnotdistinct: false }])
   } finally { await db.close() }
})

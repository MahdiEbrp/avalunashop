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

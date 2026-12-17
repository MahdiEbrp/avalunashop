import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'

/** Called only by the explicitly disposable, loopback-only phase-one suite. */
export async function rehearseCategoryRelease(databaseUrl) {
   const target = new URL(databaseUrl)
   assert.ok(process.env.TEST_DISPOSABLE_DB === '1' && ['127.0.0.1', 'localhost'].includes(target.hostname))
   const db = new pg.Client({ connectionString: databaseUrl })
   await db.connect()
   const sql = readFileSync('docs/release-sql/category-sibling-titles.sql', 'utf8')
   try {
      await db.query('CREATE SCHEMA phase1_release_check; SET search_path TO phase1_release_check')
      await db.query('CREATE TABLE "Category" (id text PRIMARY KEY, title text NOT NULL UNIQUE, "parentId" text); INSERT INTO "Category" VALUES (\'a\',\'root-a\',null),(\'b\',\'root-b\',null),(\'c\',\'child\',\'a\')')
      await db.query(sql)
      await db.query(sql)
      await db.query("INSERT INTO \"Category\" VALUES ('d','child','b')")
      await assert.rejects(db.query("INSERT INTO \"Category\" VALUES ('e','child','a')"), { code: '23505' })
      await assert.rejects(db.query("INSERT INTO \"Category\" VALUES ('f','root-a',null)"), { code: '23505' })
      await assert.rejects(db.query("UPDATE \"Category\" SET \"parentId\"='a' WHERE id='d'"), { code: '23505' })
      // A naive rollback must fail while duplicate global titles exist.
      await assert.rejects(db.query('CREATE UNIQUE INDEX "Category_title_key" ON "Category" (title)'), { code: '23505' })
      const beforeRollback = await db.query('SELECT count(*)::int AS n FROM "Category"')
      assert.equal(beforeRollback.rows[0].n, 4)
      // Controlled fixture-only removal models the precondition, not a proposed
      // production repair. Once global titles are unique, rollback is possible.
      await db.query("DELETE FROM \"Category\" WHERE id='d'")
      await db.query('BEGIN; CREATE UNIQUE INDEX "Category_title_key" ON "Category" (title); DROP INDEX "Category_parentId_title_key"; COMMIT')
      await assert.rejects(db.query("INSERT INTO \"Category\" VALUES ('g','child','b')"), { code: '23505' })
      await db.query(sql)
      // Model Prisma's ordinary nullable composite index with dirty roots.
      await db.query('DROP TABLE "Category"; CREATE TABLE "Category" (id text PRIMARY KEY, title text NOT NULL, "parentId" text, CONSTRAINT "Category_parentId_title_key" UNIQUE ("parentId",title)); INSERT INTO "Category" VALUES (\'a\',\'same\',null),(\'b\',\'same\',null)')
      await assert.rejects(db.query(sql), { code: '23505' })
      await db.query('ROLLBACK')
      const afterFailure = await db.query('SELECT count(*)::int AS n FROM "Category"')
      assert.equal(afterFailure.rows[0].n, 2)
      const previous = await db.query("SELECT indnullsnotdistinct FROM pg_index WHERE indexrelid='\"Category_parentId_title_key\"'::regclass")
      assert.equal(previous.rows[0].indnullsnotdistinct, false)
   } finally {
      await db.query('ROLLBACK; SET search_path TO public; DROP SCHEMA IF EXISTS phase1_release_check CASCADE')
      await db.end()
   }
}

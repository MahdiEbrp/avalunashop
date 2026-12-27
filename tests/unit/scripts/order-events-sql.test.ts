import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

const MIGRATION = `${SQL_DIR}/2026-12-27-order-events-notifications.sql`

describe('order events migration', () => {
   it('applies twice, enforces dedupe and append-only', async () => {
      const db = new PGlite()
      await db.exec(`
         CREATE TABLE "User" ("id" TEXT PRIMARY KEY);
         CREATE TABLE "Order" ("id" TEXT PRIMARY KEY);
         CREATE TABLE "Notification" (
            "id" TEXT PRIMARY KEY, "content" TEXT NOT NULL,
            "isRead" BOOLEAN NOT NULL DEFAULT false,
            "userId" TEXT NOT NULL,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         INSERT INTO "User" VALUES ('u1');
         INSERT INTO "Order" VALUES ('o1');
      `)
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- repo path
      const sql = await readFile(MIGRATION, 'utf8')
      for (let round = 0; round < 2; round += 1) {
         for (const statement of splitStatements(sql)) await db.query(statement)
      }
      await db.query(
         `INSERT INTO "OrderEvent" ("id","orderId","type","actorId","dedupeKey")
          VALUES ('e1','o1','created','u1','created:o1')`
      )
      await expect(
         db.query(
            `INSERT INTO "OrderEvent" ("id","orderId","type","dedupeKey")
             VALUES ('e2','o1','created','created:o1')`
         )
      ).rejects.toThrow()
      await expect(
         db.query(`UPDATE "OrderEvent" SET "type"='note' WHERE "id"='e1'`)
      ).rejects.toThrow(/append-only/)
      await expect(
         db.query(`DELETE FROM "OrderEvent" WHERE "id"='e1'`)
      ).rejects.toThrow(/append-only/)
      await db.close()
   })
})

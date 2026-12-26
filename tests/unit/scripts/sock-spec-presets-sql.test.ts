import { SPEC_PRESETS } from '@/lib/spec-presets'
import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

import { SQL_DIR } from '../../../scripts/list-sql.mjs'
import { splitStatements } from '../../../scripts/split-sql.mjs'

/**
 * Executes the sock spec preset seed against a real PostgreSQL (PGlite),
 * per AGENTS.md: a `prisma/sql/` file runs on production every deploy, so
 * reading it is not evidence. The schema is the narrow slice it touches,
 * with the unique indexes the earlier SQL files create.
 */
const MIGRATION = `${SQL_DIR}/2026-12-26-sock-spec-presets.sql`

const SCHEMA = `
CREATE TYPE "AttributeType" AS ENUM
  ('TEXT','NUMBER','BOOLEAN','SINGLE_SELECT','MULTI_SELECT','COLOR','DATE');
CREATE TABLE "AttributeGroup" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "sortOrder" INT NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX "AttributeGroup_name_key" ON "AttributeGroup" ("name");
CREATE TABLE "AttributeDefinition" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "type" "AttributeType" NOT NULL,
  "unit" TEXT,
  "isFilterable" BOOLEAN NOT NULL DEFAULT FALSE,
  "isRequired" BOOLEAN NOT NULL DEFAULT FALSE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "showOnProductPage" BOOLEAN NOT NULL DEFAULT TRUE,
  "isGlobal" BOOLEAN NOT NULL DEFAULT FALSE,
  "groupId" TEXT REFERENCES "AttributeGroup"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT "AttributeDefinition_key_key" UNIQUE ("key")
);
CREATE TABLE "AttributeOption" (
  "id" TEXT PRIMARY KEY,
  "definitionId" TEXT NOT NULL REFERENCES "AttributeDefinition"("id") ON DELETE CASCADE,
  "label" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "colorCode" TEXT,
  "sortOrder" INT NOT NULL DEFAULT 0,
  CONSTRAINT "AttributeOption_definitionId_value_key" UNIQUE ("definitionId", "value")
);
`

async function applyMigration(db: PGlite) {
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- repo-relative, built from SQL_DIR
   const sql = await readFile(MIGRATION, 'utf8')
   for (const statement of splitStatements(sql)) {
      await db.exec(statement)
   }
}

describe('2026-12-26-sock-spec-presets.sql', () => {
   it('seeds every preset as a global, optional definition with its options', async () => {
      const db = new PGlite()
      try {
         await db.exec(SCHEMA)
         await applyMigration(db)

         const definitions = await db.query<{
            key: string
            name: string
            type: string
            isGlobal: boolean
            isRequired: boolean
            groupName: string
         }>(
            `SELECT d."key", d."name", d."type"::text AS type,
                    d."isGlobal", d."isRequired", g."name" AS "groupName"
               FROM "AttributeDefinition" d
               JOIN "AttributeGroup" g ON g."id" = d."groupId"`
         )
         expect(definitions.rows).toHaveLength(SPEC_PRESETS.length)
         for (const preset of SPEC_PRESETS) {
            expect(definitions.rows).toContainEqual({
               key: preset.key,
               name: preset.name,
               type: preset.type,
               isGlobal: true,
               /* Never required: existing products must not fail publish. */
               isRequired: false,
               groupName: preset.group,
            })
            const options = await db.query<{ label: string }>(
               `SELECT o."label" FROM "AttributeOption" o
                  JOIN "AttributeDefinition" d ON d."id" = o."definitionId"
                 WHERE d."key" = $1 ORDER BY o."sortOrder"`,
               [preset.key]
            )
            expect(options.rows.map((row) => row.label)).toEqual([
               ...(preset.options ?? []),
            ])
         }
      } finally {
         await db.close()
      }
   })

   it('is idempotent and never overwrites operator edits', async () => {
      const db = new PGlite()
      try {
         await db.exec(SCHEMA)
         await applyMigration(db)
         /* The operator renames an option and deactivates a preset; the
            next deploy re-running the seed must leave both alone. */
         await db.exec(
            `UPDATE "AttributeOption" SET "label" = 'پنبهٔ ارگانیک'
              WHERE "id" = 'specpreset_material_0';
             UPDATE "AttributeDefinition" SET "isActive" = FALSE
              WHERE "key" = 'pattern';`
         )
         await applyMigration(db)
         await applyMigration(db)

         const counts = await db.query<{
            definitions: number
            options: number
         }>(
            `SELECT (SELECT COUNT(*)::int FROM "AttributeDefinition") AS definitions,
                    (SELECT COUNT(*)::int FROM "AttributeOption") AS options`
         )
         expect(counts.rows[0].definitions).toBe(SPEC_PRESETS.length)
         expect(counts.rows[0].options).toBe(
            SPEC_PRESETS.reduce(
               (total, preset) => total + (preset.options?.length ?? 0),
               0
            )
         )
         const edited = await db.query<{ label: string }>(
            `SELECT "label" FROM "AttributeOption" WHERE "id" = 'specpreset_material_0'`
         )
         expect(edited.rows[0].label).toBe('پنبهٔ ارگانیک')
         const deactivated = await db.query<{ isActive: boolean }>(
            `SELECT "isActive" FROM "AttributeDefinition" WHERE "key" = 'pattern'`
         )
         expect(deactivated.rows[0].isActive).toBe(false)
      } finally {
         await db.close()
      }
   })

   it('leaves a hand-made same-name definition alone (no second «جنس»)', async () => {
      const db = new PGlite()
      try {
         await db.exec(SCHEMA)
         await db.exec(
            `INSERT INTO "AttributeDefinition" ("id", "name", "key", "type")
             VALUES ('hand-made', 'جنس', 'attribute', 'TEXT')`
         )
         await applyMigration(db)

         const materials = await db.query<{ id: string; key: string }>(
            `SELECT "id", "key" FROM "AttributeDefinition" WHERE "name" = 'جنس'`
         )
         expect(materials.rows).toEqual([{ id: 'hand-made', key: 'attribute' }])
         const total = await db.query<{ n: number }>(
            'SELECT COUNT(*)::int AS n FROM "AttributeDefinition"'
         )
         expect(total.rows[0].n).toBe(SPEC_PRESETS.length)
      } finally {
         await db.close()
      }
   })

   it('is a no-op before the attribute tables exist (previous release)', async () => {
      const db = new PGlite()
      try {
         await applyMigration(db)
      } finally {
         await db.close()
      }
   })
})

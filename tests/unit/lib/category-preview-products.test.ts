import type { Prisma } from '@/generated/prisma/client'
import { getCategoryPreviewProducts } from '@/lib/category-preview-products'
import { PGlite } from '@electric-sql/pglite'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

it('does not query when there are no visible leaf roots', async () => {
   expect(await getCategoryPreviewProducts([])).toEqual([])
   expect(prismaMock.$queryRaw).not.toHaveBeenCalled()
})

it('answers a promise even with no leaves, so callers may .catch() it', async () => {
   /* Regression: this used to return a bare `[]`, and the storefront
      layout's `.catch()` threw on a fresh install with zero categories. */
   const result = getCategoryPreviewProducts([])
   expect(result).toBeInstanceOf(Promise)
   await expect(result.catch(() => ['fallback'])).resolves.toEqual([])
})

it('executes production SQL: four per leaf without global starvation, availability gate and stable tie ordering', async () => {
   const db = new PGlite()
   try {
      await db.exec(`
         CREATE TABLE "Product" (id text PRIMARY KEY, title text, status text, "isAvailable" boolean, "createdAt" timestamp);
         CREATE TABLE "_CategoryToProduct" ("A" text, "B" text, PRIMARY KEY ("A", "B"));
         INSERT INTO "Product" SELECT 'busy-' || n, 'Busy ' || n, 'PUBLISHED', true, '2026-01-10'::timestamp + n * interval '1 minute' FROM generate_series(1, 100) n;
         INSERT INTO "_CategoryToProduct" SELECT 'busy', id FROM "Product";
         INSERT INTO "Product" VALUES ('quiet-a','Older leaf product','PUBLISHED',true,'2026-01-01'),('quiet-b','Same time','PUBLISHED',true,'2026-01-01'),('draft','Draft','DRAFT',true,'2026-02-01'),('off','Unavailable','PUBLISHED',false,'2026-02-01');
         INSERT INTO "_CategoryToProduct" VALUES ('quiet','quiet-a'),('quiet','quiet-b'),('quiet','draft'),('quiet','off'),('busy','quiet-a');
      `)
      prismaMock.$queryRaw.mockImplementation(async (statement: Prisma.Sql) => {
         const result = await db.query(statement.text, statement.values)
         return result.rows
      })
      const result = await getCategoryPreviewProducts([
         'busy',
         'quiet',
         'empty',
         'quiet',
      ])
      expect(
         result.filter((row) => row.categoryId === 'busy').map((row) => row.id)
      ).toEqual(['busy-100', 'busy-99', 'busy-98', 'busy-97'])
      expect(
         result.filter((row) => row.categoryId === 'quiet').map((row) => row.id)
      ).toEqual(['quiet-a', 'quiet-b'])
      expect(result).toHaveLength(6)
      expect(
         (prismaMock.$queryRaw.mock.calls[0][0] as Prisma.Sql).values[0]
      ).toEqual(['busy', 'quiet', 'empty'])
   } finally {
      await db.close()
   }
})

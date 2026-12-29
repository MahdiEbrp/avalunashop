import type { Prisma } from '@/generated/prisma/client'
import { getStorefrontCategories } from '@/lib/storefront-categories'
import {
   categoryHref,
   resolveStorefrontCategory,
   storefrontCategoryTree,
} from '@/lib/storefront-category-tree'
import { PGlite } from '@electric-sql/pglite'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

it('executes the production category SQL: unique subtree counts, active ancestry, no nine-item truncation', async () => {
   const db = new PGlite()
   try {
      await db.exec(`
         CREATE TABLE "Category" ("id" text PRIMARY KEY, "title" text, "parentId" text, "sortOrder" integer, "isActive" boolean, "image" text, "description" text, "seoTitle" text, "seoDescription" text);
         CREATE TABLE "Product" ("id" text PRIMARY KEY, "status" text);
         CREATE TABLE "_CategoryToProduct" ("A" text, "B" text);
         INSERT INTO "Category" ("id", "title", "parentId", "sortOrder", "isActive") VALUES
            ('electronics','الکترونیک',null,0,true), ('mobile','موبایل','electronics',0,true),
            ('samsung','سامسونگ','mobile',0,true), ('empty','خالی',null,0,true),
            ('off','غیرفعال',null,0,false), ('hidden','فرزند غیرفعال','off',0,true),
            ('orphan','یتیم','missing',0,true), ('cycle1','چرخه','cycle2',0,true), ('cycle2','چرخه','cycle1',0,true);
         INSERT INTO "Product" VALUES ('a15','PUBLISHED'), ('shared','PUBLISHED'), ('draft','DRAFT'), ('hidden-product','PUBLISHED');
         INSERT INTO "_CategoryToProduct" VALUES ('samsung','a15'), ('samsung','shared'), ('mobile','shared'), ('electronics','shared'), ('samsung','draft'), ('hidden','hidden-product'), ('orphan','hidden-product'), ('cycle1','hidden-product');
         INSERT INTO "Category" ("id", "title", "parentId", "sortOrder", "isActive") SELECT 'root-' || n, 'دسته ' || n, null, n, true FROM generate_series(1, 11) AS n;
         INSERT INTO "_CategoryToProduct" SELECT 'root-' || n, 'a15' FROM generate_series(1, 11) AS n;
         UPDATE "Category" SET "image" = '/categories/electronics.webp' WHERE "id" = 'electronics';
         UPDATE "Category" SET "image" = '/categories/samsung.webp' WHERE "id" = 'samsung';
      `)
      // Execute the SQL template passed by the actual loader, not a transcription.
      prismaMock.$queryRaw.mockImplementation(async (statement: Prisma.Sql) => {
         const result = await db.query(statement.sql, statement.values)
         return result.rows
      })
      const categories = await getStorefrontCategories()
      expect(categories).toHaveLength(14)
      for (const id of ['electronics', 'mobile', 'samsung']) {
         expect(
            categories.find((category) => category.id === id)?.productCount
         ).toBe(2)
      }
      for (const id of [
         'hidden',
         'off',
         'orphan',
         'cycle1',
         'cycle2',
         'empty',
      ]) {
         expect(categories.some((category) => category.id === id)).toBe(false)
      }
      const tree = storefrontCategoryTree(categories)
      expect(tree).toHaveLength(12)
      expect(tree[0].image).toBe('/categories/electronics.webp')
      expect(tree[0].children.at(0)?.children.at(0)?.image).toBe(
         '/categories/samsung.webp'
      )
      const mobile = tree[0].children.at(0)
      expect(mobile?.children.at(0)?.id).toBe('samsung')
      expect(resolveStorefrontCategory(categories, 'electronics')).toEqual({
         categoryId: 'electronics',
         subtreeIds: ['electronics', 'mobile', 'samsung'],
      })
      expect(resolveStorefrontCategory(categories, 'الکترونیک')).toEqual(
         resolveStorefrontCategory(categories, 'electronics')
      )
      expect(resolveStorefrontCategory(categories, 'missing')).toEqual({
         categoryId: undefined,
         subtreeIds: [],
      })
      expect(resolveStorefrontCategory(categories)).toEqual({
         categoryId: undefined,
         subtreeIds: undefined,
      })
      expect(categoryHref('a&b')).toBe('/products?category=a%26b')
   } finally {
      await db.close()
   }
})

it('Samsung A15 linked only to Samsung is counted and found through both ancestors', async () => {
   const db = new PGlite()
   try {
      await db.exec(`
         CREATE TABLE "Category" ("id" text PRIMARY KEY, "title" text, "parentId" text, "sortOrder" integer, "isActive" boolean, "image" text, "description" text, "seoTitle" text, "seoDescription" text);
         CREATE TABLE "Product" ("id" text PRIMARY KEY, "status" text);
         CREATE TABLE "_CategoryToProduct" ("A" text, "B" text);
         INSERT INTO "Category" VALUES ('electronics','الکترونیک',null,0,true,null,null,null,null), ('mobile','موبایل','electronics',0,true,null,null,null,null), ('samsung','سامسونگ','mobile',0,true,null,null,null,null);
         INSERT INTO "Product" VALUES ('Samsung A15','PUBLISHED');
         INSERT INTO "_CategoryToProduct" VALUES ('samsung','Samsung A15');
      `)
      prismaMock.$queryRaw.mockImplementation(async (statement: Prisma.Sql) => {
         const result = await db.query(statement.sql, statement.values)
         return result.rows
      })
      const categories = await getStorefrontCategories()
      expect(
         categories.map(({ id, productCount }) => ({ id, productCount }))
      ).toEqual(
         expect.arrayContaining([
            { id: 'electronics', productCount: 1 },
            { id: 'mobile', productCount: 1 },
            { id: 'samsung', productCount: 1 },
         ])
      )
      for (const id of ['electronics', 'mobile', 'samsung']) {
         const { subtreeIds } = resolveStorefrontCategory(categories, id)
         const result = await db.query(
            'SELECT DISTINCT p."id" FROM "Product" p JOIN "_CategoryToProduct" cp ON cp."B"=p."id" WHERE cp."A" = ANY($1::text[])',
            [subtreeIds]
         )
         expect(result.rows).toEqual([{ id: 'Samsung A15' }])
      }
      const assignments = await db.query('SELECT * FROM "_CategoryToProduct"')
      expect(assignments.rows).toEqual([{ A: 'samsung', B: 'Samsung A15' }])
   } finally {
      await db.close()
   }
})

it('shares category reads across requests and reloads after catalog invalidation', async () => {
   const { revalidateTag } = await import('next/cache')
   prismaMock.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'new-root' }])
   expect(await getStorefrontCategories()).toEqual([])
   expect(await getStorefrontCategories()).toEqual([])
   expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1)
   revalidateTag('catalog', { expire: 0 })
   expect(await getStorefrontCategories()).toEqual([{ id: 'new-root' }])
})

it('heads the listing with the exact selected category, keeping ancestors for the breadcrumb only', async () => {
   const { listingHeading } = await import('@/lib/storefront-category-tree')
   const categories = [
      {
         id: 'fashion',
         title: 'مد و پوشاک',
         description: 'توضیحات دستهٔ والد',
         parentId: null,
      },
      { id: 'socks', title: 'جوراب', description: null, parentId: 'fashion' },
      {
         id: 'women-socks',
         title: 'جوراب زنانه',
         description: 'جوراب‌های زنانه در طرح‌های متنوع',
         image: 'https://example.com/socks.jpg',
         seoTitle: 'خرید جوراب زنانه',
         seoDescription: 'متای جوراب زنانه',
         parentId: 'socks',
      },
   ]
   expect(listingHeading(categories, 'women-socks', 'فروشگاه اکسسوری')).toEqual(
      {
         title: 'جوراب زنانه',
         description: 'جوراب‌های زنانه در طرح‌های متنوع',
         seoTitle: 'خرید جوراب زنانه',
         seoDescription: 'متای جوراب زنانه',
         image: 'https://example.com/socks.jpg',
         isCategory: true,
         ancestors: [
            { id: 'fashion', title: 'مد و پوشاک' },
            { id: 'socks', title: 'جوراب' },
         ],
      }
   )
   // The selected child has no description: the caller derives the subtitle
   // from «جوراب» itself — never the parent's title/description and never the
   // generic «زیورآلات، کیف…» text.
   expect(listingHeading(categories, 'socks', 'فروشگاه اکسسوری')).toEqual({
      title: 'جوراب',
      description: null,
      seoTitle: null,
      seoDescription: null,
      image: null,
      isCategory: true,
      ancestors: [{ id: 'fashion', title: 'مد و پوشاک' }],
   })
   expect(listingHeading(categories, undefined, 'فروشگاه اکسسوری')).toEqual({
      title: 'فروشگاه اکسسوری',
      description: null,
      seoTitle: null,
      seoDescription: null,
      image: null,
      isCategory: false,
      ancestors: [],
   })
   expect(listingHeading(categories, 'missing', 'فروشگاه اکسسوری')).toEqual({
      title: 'فروشگاه اکسسوری',
      description: null,
      seoTitle: null,
      seoDescription: null,
      image: null,
      isCategory: false,
      ancestors: [],
   })
})

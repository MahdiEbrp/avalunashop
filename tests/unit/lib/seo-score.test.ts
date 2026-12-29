import { buildSeoAudit, duplicateIds, filterSeoRows } from '@/lib/seo-audit'
import {
   isCleanSlug,
   scoreBlogSeo,
   scoreBrandSeo,
   scoreCategorySeo,
   scoreProductSeo,
   seoGrade,
} from '@/lib/seo-score'
import { describe, expect, it } from 'vitest'

const perfectProduct = {
   title: 'جوراب زنانه نخی طرح قلب',
   seoTitle: 'خرید جوراب زنانه نخی طرح قلب با ارسال سریع',
   seoDescription: 'ا'.repeat(140),
   slug: 'women-cotton-socks-heart',
   description: 'ب'.repeat(400),
   imageCount: 4,
   keywordCount: 4,
   price: 99_000,
   stock: 12,
   categoryCount: 1,
   hasBrand: true,
   attributeCount: 4,
}

describe('seo scoring', () => {
   it('weights sum to 100 for every entity kind', () => {
      const scores = [
         scoreProductSeo(perfectProduct),
         scoreCategorySeo({
            title: 'جوراب زنانه',
            seoTitle: 'خرید جوراب زنانه نخی با ارسال سریع',
            seoDescription: 'ا'.repeat(140),
            description: 'ا'.repeat(250),
            hasImage: true,
            productCount: 5,
            isActive: true,
         }),
         scoreBlogSeo({
            title: 'راهنمای انتخاب جوراب مناسب فصل سرد',
            slug: 'socks-guide',
            description: 'ا'.repeat(140),
            hasCover: true,
            content: `## تیتر\n${'ا'.repeat(1600)}\n## تیتر دوم`,
            keywordCount: 3,
         }),
         scoreBrandSeo({
            title: 'آوالونا',
            seoTitle: 'محصولات برند آوالونا با ارسال سریع',
            seoDescription: 'ا'.repeat(140),
            description: 'ا'.repeat(200),
            hasLogo: true,
            productCount: 5,
         }),
      ]
      for (const scored of scores) {
         expect(
            scored.checks.reduce((sum, check) => sum + check.weight, 0)
         ).toBe(100)
         expect(scored.score).toBe(100)
         expect(scored.grade).toBe('excellent')
      }
   })

   it('missing meta description is a critical fail and costs its weight', () => {
      const scored = scoreProductSeo({ ...perfectProduct, seoDescription: '' })
      const check = scored.checks.find((c) => c.id === 'meta-description')
      expect(check?.status).toBe('fail')
      expect(check?.severity).toBe('critical')
      expect(scored.score).toBe(80)
   })

   it('warn earns half weight', () => {
      const scored = scoreProductSeo({ ...perfectProduct, imageCount: 1 })
      expect(scored.checks.find((c) => c.id === 'images')?.status).toBe('warn')
      expect(scored.score).toBe(95)
   })

   it('grade boundaries', () => {
      expect(seoGrade(85)).toBe('excellent')
      expect(seoGrade(84)).toBe('good')
      expect(seoGrade(70)).toBe('good')
      expect(seoGrade(69)).toBe('needs-work')
      expect(seoGrade(50)).toBe('needs-work')
      expect(seoGrade(49)).toBe('weak')
   })

   it('slug quality', () => {
      expect(isCleanSlug('women-socks-2')).toBe(true)
      expect(isCleanSlug('Women Socks')).toBe(false)
      expect(isCleanSlug('جوراب')).toBe(false)
      expect(isCleanSlug('-socks-')).toBe(false)
   })

   it('category and brand meta checks mirror the product ones', () => {
      const category = scoreCategorySeo({
         title: 'جوراب زنانه',
         description: 'ا'.repeat(250),
         hasImage: true,
         productCount: 5,
         isActive: true,
      })
      expect(
         category.checks.find((c) => c.id === 'meta-description')?.status
      ).toBe('fail')
      expect(category.checks.find((c) => c.id === 'meta-title')?.status).toBe(
         'warn'
      )
      /* 100 - 20 (meta description) - 5 (half of meta title warn) */
      expect(category.score).toBe(75)

      const brand = scoreBrandSeo({
         title: 'آوالونا',
         seoTitle: 'محصولات برند آوالونا با ارسال سریع',
         seoDescription: 'کوتاه',
         description: 'ا'.repeat(200),
         hasLogo: true,
         productCount: 5,
      })
      expect(
         brand.checks.find((c) => c.id === 'meta-description')?.status
      ).toBe('warn')
      expect(brand.score).toBe(90)
   })

   it('thin blog content fails', () => {
      const scored = scoreBlogSeo({
         title: 'مقاله کوتاه',
         slug: 'short',
         description: '',
         hasCover: false,
         content: 'کوتاه',
         keywordCount: 0,
      })
      expect(scored.grade).toBe('weak')
      expect(scored.checks.find((c) => c.id === 'content')?.status).toBe('fail')
   })
})

const row = (id: string, overrides: Record<string, unknown> = {}) => ({
   kind: 'product' as const,
   id,
   title: `محصول ${id}`,
   editHref: `/admin/products/${id}`,
   published: true,
   score: 60,
   grade: 'needs-work' as const,
   gradeLabel: 'نیازمند بهبود',
   issues: [
      {
         id: 'meta-description',
         label: 'توضیحات متا',
         status: 'fail' as const,
         weight: 20,
         hint: '',
         severity: 'critical' as const,
      },
   ],
   metaTitle: 'عنوان یکسان',
   metaDescription: null,
   slug: `slug-${id}`,
   ...overrides,
})
describe('seo audit aggregation', () => {
   it('duplicate detection ignores empty values', () => {
      expect(
         duplicateIds([
            { id: 'a', value: 'x' },
            { id: 'b', value: 'X' },
            { id: 'c', value: '' },
            { id: 'd', value: null },
         ])
      ).toEqual(new Set(['a', 'b']))
   })

   it('alerts group by check, drafts raise none, duplicates flagged', () => {
      const audit = buildSeoAudit([
         row('1'),
         row('2'),
         row('3', { published: false, metaTitle: 'دیگر' }),
      ])
      const meta = audit.alerts.find((a) => a.checkId === 'meta-description')
      expect(meta?.count).toBe(2)
      expect(meta?.severity).toBe('critical')
      const duplicate = audit.alerts.find(
         (a) => a.checkId === 'duplicate-meta-title'
      )
      expect(duplicate?.count).toBe(2)
      expect(audit.alertCounts.critical).toBe(4)
      expect(audit.totalEntities).toBe(3)
   })

   it('site score weights kinds and rows sort worst first', () => {
      const audit = buildSeoAudit([
         row('1', { score: 90, metaTitle: 'الف', issues: [] }),
         row('2', { score: 30, metaTitle: 'ب', issues: [] }),
      ])
      expect(audit.rows[0].id).toBe('2')
      expect(audit.siteScore).toBe(60)
   })

   it('duplicate category meta titles are flagged critical', () => {
      const audit = buildSeoAudit([
         row('1', {
            kind: 'category' as const,
            title: 'دسته ۱',
            editHref: '/admin/categories/1',
            issues: [],
         }),
         row('2', {
            kind: 'category' as const,
            title: 'دسته ۲',
            editHref: '/admin/categories/2',
            issues: [],
         }),
      ])
      const duplicate = audit.alerts.find(
         (a) => a.checkId === 'duplicate-meta-title'
      )
      expect(duplicate?.count).toBe(2)
      expect(duplicate?.severity).toBe('critical')
   })

   it('filter by kind and Persian-variant search', () => {
      const audit = buildSeoAudit([
         row('1', { title: 'جوراب یک', metaTitle: 'الف' }),
         row('2', { title: 'کلاه دو', metaTitle: 'ب' }),
      ])
      expect(filterSeoRows(audit.rows, { q: 'جوراب' })).toHaveLength(1)
      expect(filterSeoRows(audit.rows, { kind: 'blog' })).toHaveLength(0)
      expect(filterSeoRows(audit.rows, { kind: 'all' })).toHaveLength(2)
   })
})

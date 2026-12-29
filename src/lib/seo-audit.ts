import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { searchVariants } from '@/lib/search'
import {
   type SeoCheck,
   type SeoEntityKind,
   type SeoGrade,
   type SeoSeverity,
   scoreBlogSeo,
   scoreBrandSeo,
   scoreCategorySeo,
   scoreProductSeo,
   seoGrade,
} from '@/lib/seo-score'
import { unstable_cache } from 'next/cache'

/**
 * Live SEO audit over the catalogue and content.
 *
 * Alerts are derived from the scoring checks on every render — there is no
 * alerts table to drift out of date. Fix the entity, reload, alert gone.
 * Drafts are scored too but flagged, and they never raise critical alerts:
 * an unfinished draft is the normal state of work, not an incident.
 */

export interface SeoEntityRow {
   kind: SeoEntityKind
   id: string
   title: string
   editHref: string
   published: boolean
   score: number
   grade: SeoGrade
   gradeLabel: string
   issues: SeoCheck[]
}

export interface SeoAlertGroup {
   kind: SeoEntityKind
   checkId: string
   label: string
   severity: SeoSeverity
   count: number
   examples: { title: string; editHref: string }[]
}

export interface SeoAudit {
   siteScore: number
   siteGrade: SeoGrade
   totalEntities: number
   gradeCounts: Record<SeoGrade, number>
   kindCounts: Record<SeoEntityKind, number>
   kindScores: Partial<Record<SeoEntityKind, number>>
   alerts: SeoAlertGroup[]
   alertCounts: Record<SeoSeverity, number>
   rows: SeoEntityRow[]
}

const KIND_WEIGHT: Record<SeoEntityKind, number> = {
   product: 50,
   category: 20,
   blog: 20,
   brand: 10,
}

const DUPLICATE_LABELS = {
   'duplicate-meta-title': 'عنوان متای تکراری',
   'duplicate-meta-description': 'توضیحات متای تکراری',
   'duplicate-slug': 'اسلاگ تکراری',
} as const

type DuplicateCheckId = keyof typeof DUPLICATE_LABELS

function normalizeKey(value?: string | null): string {
   return (value ?? '').trim().toLocaleLowerCase('fa-IR')
}

/** Ids whose normalized value appears more than once (empty never counts). */
export function duplicateIds(
   entries: readonly { id: string; value?: string | null }[]
): Set<string> {
   const seen = new Map<string, string[]>()
   for (const entry of entries) {
      const key = normalizeKey(entry.value)
      if (!key) continue
      seen.set(key, [...(seen.get(key) ?? []), entry.id])
   }
   const duplicates = new Set<string>()
   for (const ids of seen.values()) {
      if (ids.length > 1) {
         for (const id of ids) duplicates.add(id)
      }
   }
   return duplicates
}

function duplicateCheck(id: DuplicateCheckId): SeoCheck {
   return {
      id,
      label: DUPLICATE_LABELS[id],
      status: 'fail',
      weight: 0,
      hint: 'مقدار یکتا برای هر صفحه بنویسید؛ تکراری‌ها با هم رقابت می‌کنند.',
      severity: 'critical',
   }
}

interface RawRow extends SeoEntityRow {
   metaTitle?: string | null
   metaDescription?: string | null
   slug?: string | null
}

function applyDuplicates(rows: RawRow[]): SeoEntityRow[] {
   const byKind = new Map<SeoEntityKind, RawRow[]>()
   for (const row of rows) {
      byKind.set(row.kind, [...(byKind.get(row.kind) ?? []), row])
   }
   const flagged = new Map<string, SeoCheck[]>()
   const flag = (ids: Set<string>, checkId: DuplicateCheckId) => {
      for (const id of ids) {
         flagged.set(id, [...(flagged.get(id) ?? []), duplicateCheck(checkId)])
      }
   }
   for (const group of byKind.values()) {
      flag(
         duplicateIds(group.map((r) => ({ id: r.id, value: r.metaTitle }))),
         'duplicate-meta-title'
      )
      flag(
         duplicateIds(
            group.map((r) => ({ id: r.id, value: r.metaDescription }))
         ),
         'duplicate-meta-description'
      )
      flag(
         duplicateIds(group.map((r) => ({ id: r.id, value: r.slug }))),
         'duplicate-slug'
      )
   }
   return rows.map((row) => {
      const extra = flagged.get(row.id) ?? []
      return {
         kind: row.kind,
         id: row.id,
         title: row.title,
         editHref: row.editHref,
         published: row.published,
         score: row.score,
         grade: row.grade,
         gradeLabel: row.gradeLabel,
         issues: [...extra, ...row.issues],
      }
   })
}

function collectAlerts(rows: SeoEntityRow[]): {
   alerts: SeoAlertGroup[]
   alertCounts: Record<SeoSeverity, number>
} {
   const alertMap = new Map<string, SeoAlertGroup>()
   const alertCounts: Record<SeoSeverity, number> = {
      critical: 0,
      warning: 0,
      suggestion: 0,
   }
   for (const row of rows) {
      if (!row.published) continue
      for (const issue of row.issues) {
         if (issue.status === 'pass') continue
         const severity: SeoSeverity =
            issue.status === 'fail' ? issue.severity : 'warning'
         alertCounts[severity] += 1
         const key = `${row.kind}:${issue.id}`
         const group = alertMap.get(key) ?? {
            kind: row.kind,
            checkId: issue.id,
            label: issue.label,
            severity,
            count: 0,
            examples: [],
         }
         group.count += 1
         if (group.examples.length < 3) {
            group.examples.push({ title: row.title, editHref: row.editHref })
         }
         alertMap.set(key, group)
      }
   }
   const severityOrder: Record<SeoSeverity, number> = {
      critical: 0,
      warning: 1,
      suggestion: 2,
   }
   const alerts = [...alertMap.values()].toSorted(
      (a, b) =>
         severityOrder[a.severity] - severityOrder[b.severity] ||
         b.count - a.count
   )
   return { alerts, alertCounts }
}

export function buildSeoAudit(rawRows: RawRow[]): SeoAudit {
   const rows = applyDuplicates(rawRows).toSorted(
      (a, b) => a.score - b.score || a.title.localeCompare(b.title, 'fa-IR')
   )
   const gradeCounts: Record<SeoGrade, number> = {
      excellent: 0,
      good: 0,
      'needs-work': 0,
      weak: 0,
   }
   const kindCounts: Record<SeoEntityKind, number> = {
      product: 0,
      category: 0,
      blog: 0,
      brand: 0,
   }
   const kindTotals: Record<SeoEntityKind, number> = {
      product: 0,
      category: 0,
      blog: 0,
      brand: 0,
   }
   for (const row of rows) {
      gradeCounts[row.grade] += 1
      kindCounts[row.kind] += 1
      kindTotals[row.kind] += row.score
   }
   const kindScores: Partial<Record<SeoEntityKind, number>> = {}
   let weighted = 0
   let weightSum = 0
   for (const kind of Object.keys(kindCounts) as SeoEntityKind[]) {
      if (!kindCounts[kind]) continue
      const average = kindTotals[kind] / kindCounts[kind]
      kindScores[kind] = Math.round(average)
      weighted += average * KIND_WEIGHT[kind]
      weightSum += KIND_WEIGHT[kind]
   }
   const siteScore = weightSum ? Math.round(weighted / weightSum) : 100

   const { alerts, alertCounts } = collectAlerts(rows)

   return {
      siteScore,
      siteGrade: seoGrade(siteScore),
      totalEntities: rows.length,
      gradeCounts,
      kindCounts,
      kindScores,
      alerts,
      alertCounts,
      rows,
   }
}

/** Persian-aware in-memory title search over scored rows. */
export function filterSeoRows(
   rows: readonly SeoEntityRow[],
   query: { kind?: string; q?: string }
): SeoEntityRow[] {
   const variants = query.q?.trim() ? searchVariants(query.q) : []
   return rows.filter((row) => {
      if (query.kind && query.kind !== 'all' && row.kind !== query.kind) {
         return false
      }
      if (variants.length === 0) return true
      const title = row.title.toLocaleLowerCase('fa-IR')
      return variants.some((variant) =>
         title.includes(variant.toLocaleLowerCase('fa-IR'))
      )
   })
}

export async function getSeoAudit(): Promise<SeoAudit> {
   const [products, categories, blogs, brands] = await Promise.all([
      prisma.product.findMany({
         where: { status: { in: ['PUBLISHED', 'DRAFT'] } },
         select: {
            id: true,
            title: true,
            seoTitle: true,
            seoDescription: true,
            slug: true,
            description: true,
            images: true,
            keywords: true,
            price: true,
            stock: true,
            status: true,
            brandId: true,
            _count: { select: { categories: true, attributeValues: true } },
         },
      }),
      prisma.category.findMany({
         select: {
            id: true,
            title: true,
            seoTitle: true,
            seoDescription: true,
            description: true,
            image: true,
            isActive: true,
            _count: { select: { products: true } },
         },
      }),
      prisma.blog.findMany({
         select: {
            slug: true,
            title: true,
            description: true,
            image: true,
            content: true,
            keywords: true,
            isPublished: true,
         },
      }),
      prisma.brand.findMany({
         select: {
            id: true,
            title: true,
            seoTitle: true,
            seoDescription: true,
            description: true,
            logo: true,
            _count: { select: { products: true } },
         },
      }),
   ])

   const rows: RawRow[] = [
      ...products.map((product) => {
         const scored = scoreProductSeo({
            title: product.title,
            seoTitle: product.seoTitle,
            seoDescription: product.seoDescription,
            slug: product.slug,
            description: product.description,
            imageCount: product.images.length,
            keywordCount: product.keywords.length,
            price: product.price,
            stock: product.stock,
            categoryCount: product._count.categories,
            hasBrand: Boolean(product.brandId),
            attributeCount: product._count.attributeValues,
         })
         return {
            kind: 'product' as const,
            id: product.id,
            title: product.title,
            editHref: `/admin/products/${product.id}`,
            published: product.status === 'PUBLISHED',
            score: scored.score,
            grade: scored.grade,
            gradeLabel: scored.gradeLabel,
            issues: scored.checks.filter((check) => check.status !== 'pass'),
            metaTitle: product.seoTitle,
            metaDescription: product.seoDescription,
            slug: product.slug,
         }
      }),
      ...categories.map((category) => {
         const scored = scoreCategorySeo({
            title: category.title,
            seoTitle: category.seoTitle,
            seoDescription: category.seoDescription,
            description: category.description,
            hasImage: Boolean(category.image),
            productCount: category._count.products,
            isActive: category.isActive,
         })
         return {
            kind: 'category' as const,
            id: category.id,
            title: category.title,
            editHref: `/admin/categories/${category.id}`,
            published: category.isActive,
            score: scored.score,
            grade: scored.grade,
            gradeLabel: scored.gradeLabel,
            issues: scored.checks.filter((check) => check.status !== 'pass'),
            metaTitle: category.seoTitle,
            metaDescription: category.seoDescription,
         }
      }),
      ...blogs.map((blog) => {
         const scored = scoreBlogSeo({
            title: blog.title,
            slug: blog.slug,
            description: blog.description,
            hasCover: Boolean(blog.image),
            content: blog.content,
            keywordCount: blog.keywords.length,
         })
         return {
            kind: 'blog' as const,
            id: blog.slug,
            title: blog.title,
            editHref: `/admin/blogs/${blog.slug}`,
            published: blog.isPublished,
            score: scored.score,
            grade: scored.grade,
            gradeLabel: scored.gradeLabel,
            issues: scored.checks.filter((check) => check.status !== 'pass'),
            metaDescription: blog.description,
            slug: blog.slug,
         }
      }),
      ...brands.map((brand) => {
         const scored = scoreBrandSeo({
            title: brand.title,
            seoTitle: brand.seoTitle,
            seoDescription: brand.seoDescription,
            description: brand.description,
            hasLogo: Boolean(brand.logo),
            productCount: brand._count.products,
         })
         return {
            kind: 'brand' as const,
            id: brand.id,
            title: brand.title,
            editHref: `/admin/brands/${brand.id}`,
            published: true,
            score: scored.score,
            grade: scored.grade,
            gradeLabel: scored.gradeLabel,
            issues: scored.checks.filter((check) => check.status !== 'pass'),
            metaTitle: brand.seoTitle,
            metaDescription: brand.seoDescription,
         }
      }),
   ]
   return buildSeoAudit(rows)
}

/**
 * Critical-alert count for the sidebar badge. The full audit scans the
 * catalogue, so it is cached for five minutes and invalidated with the
 * catalog tag every catalog write already busts — the badge is a hint,
 * never a reason to slow every admin page down.
 */
export const getSeoCriticalCount = unstable_cache(
   async (): Promise<number> => {
      const audit = await getSeoAudit()
      return audit.alertCounts.critical
   },
   ['seo-critical-count'],
   { revalidate: 300, tags: [CATALOG_TAG] }
)

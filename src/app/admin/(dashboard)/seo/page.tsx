import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   clampPage,
   parsePageParam,
   totalPagesFor,
} from '@/lib/admin/list-query'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { filterSeoRows, getSeoAudit } from '@/lib/seo-audit'
import type { SeoEntityKind, SeoGrade, SeoSeverity } from '@/lib/seo-score'
import { cn } from '@/lib/utils'
import { CheckCircle2Icon, ChevronLeftIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20
const KINDS: (SeoEntityKind | 'all')[] = [
   'all',
   'product',
   'category',
   'blog',
   'brand',
]

const GRADE_TONE: Record<SeoGrade, 'success' | 'info' | 'warning' | 'danger'> =
   {
      excellent: 'success',
      good: 'info',
      'needs-work': 'warning',
      weak: 'danger',
   }

const SEVERITY_TONE: Record<SeoSeverity, 'danger' | 'warning' | 'info'> = {
   critical: 'danger',
   warning: 'warning',
   suggestion: 'info',
}

interface SeoSearchParams {
   kind?: string
   q?: string
   page?: string
}

export default async function SeoPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<SeoSearchParams> }>) {
   await requireAdminPagePermission('seo')
   const params = (await searchParams) ?? {}
   const kind: SeoEntityKind | 'all' = KINDS.includes(
      params.kind as SeoEntityKind
   )
      ? (params.kind as SeoEntityKind)
      : 'all'
   const [t, audit] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminSeo),
      getSeoAudit(),
   ])
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   const filtered = filterSeoRows(audit.rows, { kind, q: params.q })
   const page = clampPage(
      parsePageParam(params.page),
      filtered.length,
      PAGE_SIZE
   )
   const totalPages = totalPagesFor(filtered.length, PAGE_SIZE)
   const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

   /* «نیازمند توجه» یعنی صفحه منتشرشده‌ای که دست‌کم یک مشکل دارد؛ همین عدد
      در جمله خلاصه بالای صفحه می‌آید تا معلوم باشد چقدر کار مانده است. */
   const attentionCount = audit.rows.filter(
      (row) => row.published && row.issues.length > 0
   ).length
   const topActions = audit.alerts.slice(0, 5)

   const kindKeys = {
      all: 'kindAll',
      product: 'kindProduct',
      category: 'kindCategory',
      blog: 'kindBlog',
      brand: 'kindBrand',
   } as const
   const kindLabel = (value: SeoEntityKind | 'all') => t(kindKeys[value])
   const severityKeys = {
      critical: 'severityCritical',
      warning: 'severityWarning',
      suggestion: 'severitySuggestion',
   } as const
   const severityLabel = (value: SeoSeverity) => t(severityKeys[value])
   const issuesText = (issues: { label: string }[]) => {
      if (issues.length === 0) return t('noIssues')
      const shown = issues
         .slice(0, 4)
         .map((issue) => issue.label)
         .join(' · ')
      if (issues.length <= 4) return shown
      return `${shown} · ${t('moreIssues', {
         count: nf.format(issues.length - 4),
      })}`
   }
   const pageHref = (target: number) => {
      const search = new URLSearchParams()
      if (kind !== 'all') search.set('kind', kind)
      if (params.q) search.set('q', params.q)
      if (target > 1) search.set('page', String(target))
      const query = search.toString()
      return query ? `/admin/seo?${query}` : '/admin/seo'
   }

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle')}
            description={t('pageDescription')}
         />

         {/* خلاصه در یک جمله: امتیاز چقدر است و چقدر کار مانده. */}
         <section className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
            <div className="flex items-baseline gap-1">
               <span className="text-4xl font-bold tabular-nums">
                  {nf.format(audit.siteScore)}
               </span>
               <span className="text-sm text-muted-foreground">
                  {t('summaryOutOf')}
               </span>
            </div>
            <p className="min-w-56 flex-1 text-sm">
               {attentionCount > 0
                  ? t('summaryNeeds', {
                       score: nf.format(audit.siteScore),
                       count: nf.format(attentionCount),
                    })
                  : t('summaryGood', {
                       score: nf.format(audit.siteScore),
                    })}
            </p>
         </section>

         {/* مهم‌ترین کارها: هر مورد مستقیم به صفحه ویرایش همان صفحه می‌رود. */}
         {topActions.length > 0 ? (
            <section className="rounded-xl border border-border bg-card p-4">
               <h2 className="text-base font-semibold">
                  {t('topActionsTitle')}
               </h2>
               <p className="mt-1 text-xs text-muted-foreground">
                  {t('topActionsHint')}
               </p>
               <ul className="mt-3 space-y-3">
                  {topActions.map((alert) => (
                     <li
                        key={`${alert.kind}-${alert.severity}-${alert.checkId}`}
                        className="text-sm"
                     >
                        <div className="flex flex-wrap items-center gap-2">
                           <Badge tone={SEVERITY_TONE[alert.severity]}>
                              {severityLabel(alert.severity)}
                           </Badge>
                           <span className="font-medium">
                              {t('topActionItem', {
                                 label: alert.label,
                                 kind: kindLabel(alert.kind),
                                 count: nf.format(alert.count),
                              })}
                           </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 ps-1">
                           {alert.examples.map((example) => (
                              <Link
                                 key={example.editHref}
                                 href={example.editHref}
                                 className="text-xs text-primary underline-offset-4 hover:underline"
                              >
                                 {example.title}
                              </Link>
                           ))}
                           {alert.count > alert.examples.length ? (
                              <Link
                                 href={`/admin/seo?kind=${alert.kind}`}
                                 className="text-xs text-muted-foreground underline-offset-4 hover:underline"
                              >
                                 {t('moreItems', {
                                    count: nf.format(
                                       alert.count - alert.examples.length
                                    ),
                                 })}
                              </Link>
                           ) : null}
                        </div>
                     </li>
                  ))}
               </ul>
            </section>
         ) : (
            <section className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm">
               <CheckCircle2Icon className="size-5 text-tone-success" />
               <span>{t('alertsEmpty')}</span>
            </section>
         )}

         <div className="flex flex-wrap items-center gap-2">
            {KINDS.map((value) => (
               <Link
                  key={value}
                  href={
                     value === 'all' ? '/admin/seo' : `/admin/seo?kind=${value}`
                  }
                  className={cn(
                     'rounded-lg border border-border px-3 py-1.5 text-sm transition-colors',
                     kind === value
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
               >
                  {kindLabel(value)}
                  {value === 'all'
                     ? ''
                     : ` · ${nf.format(audit.kindCounts[value])}`}
               </Link>
            ))}
            <form
               action="/admin/seo"
               className="ms-auto flex items-center gap-2"
            >
               {kind !== 'all' && (
                  <Input type="hidden" name="kind" value={kind} />
               )}
               <Input
                  name="q"
                  defaultValue={params.q ?? ''}
                  placeholder={t('searchPlaceholder')}
                  className="w-56"
               />
               <Button type="submit" variant="outline">
                  {t('search')}
               </Button>
            </form>
         </div>

         {/* هر کارت یک صفحه است و کل کارت به صفحه ویرایش همان مورد می‌رود. */}
         <section aria-label={t('listTitle')} className="space-y-2">
            {pageRows.map((row) => (
               <Link
                  key={`${row.kind}-${row.id}`}
                  href={row.editHref}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
               >
                  <div className="min-w-0 flex-1">
                     <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{row.title}</span>
                        <Badge tone="neutral">{kindLabel(row.kind)}</Badge>
                        {row.published ? null : (
                           <Badge tone="neutral">{t('draft')}</Badge>
                        )}
                        <Badge tone={GRADE_TONE[row.grade]}>
                           {t('rowScore', {
                              score: nf.format(row.score),
                              grade: row.gradeLabel,
                           })}
                        </Badge>
                     </div>
                     <p className="mt-1 text-xs text-muted-foreground">
                        {issuesText(row.issues)}
                     </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-primary">
                     {t('goEdit')}
                     <ChevronLeftIcon className="size-4" />
                  </span>
               </Link>
            ))}
            {pageRows.length === 0 ? (
               <p className="rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  {t('empty')}
               </p>
            ) : null}
         </section>

         {totalPages > 1 ? (
            <div className="flex items-center justify-between text-sm">
               <span className="text-muted-foreground">
                  {t('pageOf', {
                     page: nf.format(page),
                     totalPages: nf.format(totalPages),
                  })}
               </span>
               <div className="flex gap-2">
                  {page > 1 ? (
                     <Link
                        className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        href={pageHref(page - 1)}
                     >
                        {t('previous')}
                     </Link>
                  ) : null}
                  {page < totalPages ? (
                     <Link
                        className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        href={pageHref(page + 1)}
                     >
                        {t('next')}
                     </Link>
                  ) : null}
               </div>
            </div>
         ) : null}
      </div>
   )
}

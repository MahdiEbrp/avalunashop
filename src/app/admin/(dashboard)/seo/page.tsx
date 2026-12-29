import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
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
import {
   AlertTriangleIcon,
   GaugeIcon,
   LightbulbIcon,
   OctagonAlertIcon,
} from 'lucide-react'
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
   let siteTone: 'success' | 'warning' | 'danger' = 'danger'
   if (audit.siteScore >= 70) siteTone = 'success'
   else if (audit.siteScore >= 50) siteTone = 'warning'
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

         <AdminStats
            items={[
               {
                  id: 'site-score',
                  label: t('siteScore'),
                  value: nf.format(audit.siteScore),
                  tone: siteTone,
                  icon: GaugeIcon,
               },
               {
                  id: 'critical',
                  label: t('criticalAlerts'),
                  value: nf.format(audit.alertCounts.critical),
                  tone: audit.alertCounts.critical ? 'danger' : 'success',
                  icon: OctagonAlertIcon,
               },
               {
                  id: 'warnings',
                  label: t('warnings'),
                  value: nf.format(audit.alertCounts.warning),
                  tone: audit.alertCounts.warning ? 'warning' : 'success',
                  icon: AlertTriangleIcon,
               },
               {
                  id: 'entities',
                  label: t('entities'),
                  value: nf.format(audit.totalEntities),
                  icon: LightbulbIcon,
               },
            ]}
         />
         <p className="text-xs text-muted-foreground">
            {t('distribution', {
               excellent: nf.format(audit.gradeCounts.excellent),
               good: nf.format(audit.gradeCounts.good),
               needsWork: nf.format(audit.gradeCounts['needs-work']),
               weak: nf.format(audit.gradeCounts.weak),
            })}
         </p>

         <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-base font-semibold">{t('alertsTitle')}</h2>
            {audit.alerts.length > 0 ? (
               <ul className="mt-3 space-y-2">
                  {audit.alerts.slice(0, 12).map((alert) => (
                     <li
                        key={`${alert.severity}-${alert.checkId}-${alert.label}`}
                        className="flex flex-wrap items-center gap-2 text-sm"
                     >
                        <Badge tone={SEVERITY_TONE[alert.severity]}>
                           {severityLabel(alert.severity)}
                        </Badge>
                        <span className="font-medium">{alert.label}</span>
                        <span className="text-muted-foreground">
                           {t('alertCount', {
                              count: nf.format(alert.count),
                           })}
                        </span>
                        <span className="flex flex-wrap gap-2">
                           {alert.examples.map((example) => (
                              <Link
                                 key={example.editHref}
                                 href={example.editHref}
                                 className="text-xs text-primary underline-offset-4 hover:underline"
                              >
                                 {example.title}
                              </Link>
                           ))}
                        </span>
                     </li>
                  ))}
               </ul>
            ) : (
               <p className="mt-2 text-sm text-muted-foreground">
                  {t('alertsEmpty')}
               </p>
            )}
         </section>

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
                  {value !== 'all' && audit.kindScores[value] !== undefined
                     ? ` · ${nf.format(audit.kindScores[value])}`
                     : ''}
               </Link>
            ))}
            <form
               action="/admin/seo"
               className="ms-auto flex items-center gap-2"
            >
               {kind === 'all' ? null : (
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

         <section className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-180 text-sm">
               <thead>
                  <tr className="border-b border-border text-start text-xs text-muted-foreground">
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colEntity')}
                     </th>
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colKind')}
                     </th>
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colScore')}
                     </th>
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colGrade')}
                     </th>
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colIssues')}
                     </th>
                     <th className="px-4 py-3 text-start font-medium">
                        {t('colAction')}
                     </th>
                  </tr>
               </thead>
               <tbody>
                  {pageRows.map((row) => (
                     <tr
                        key={`${row.kind}-${row.id}`}
                        className="border-b border-border last:border-0"
                     >
                        <td className="px-4 py-3 font-medium">
                           {row.title}
                           {row.published ? null : (
                              <Badge tone="neutral" className="ms-2">
                                 {t('draft')}
                              </Badge>
                           )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                           {kindLabel(row.kind)}
                        </td>
                        <td className="px-4 py-3 font-bold tabular-nums">
                           {nf.format(row.score)}
                        </td>
                        <td className="px-4 py-3">
                           <Badge tone={GRADE_TONE[row.grade]}>
                              {row.gradeLabel}
                           </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                           {row.issues.length > 0
                              ? row.issues
                                   .slice(0, 3)
                                   .map((issue) => issue.label)
                                   .join(' · ')
                              : t('noIssues')}
                        </td>
                        <td className="px-4 py-3">
                           <Link
                              href={row.editHref}
                              className="text-primary underline-offset-4 hover:underline"
                           >
                              {t('edit')}
                           </Link>
                        </td>
                     </tr>
                  ))}
                  {pageRows.length === 0 ? (
                     <tr>
                        <td
                           colSpan={6}
                           className="px-4 py-8 text-center text-muted-foreground"
                        >
                           {t('empty')}
                        </td>
                     </tr>
                  ) : null}
               </tbody>
            </table>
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

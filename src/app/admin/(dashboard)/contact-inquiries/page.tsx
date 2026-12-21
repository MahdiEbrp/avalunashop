import { MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { rolesOf } from '@/lib/admin-scope'
import { hasPermission } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { MessageCircleIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { InquiryStatusForm } from './status-form'

export const dynamic = 'force-dynamic'

export default async function ContactInquiriesPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<{ page?: string }> }>) {
   const requestHeaders = await headers()
   const viewerId = requestHeaders.get('x-user-id')
   const viewerRoles = viewerId ? await rolesOf(viewerId) : []
   if (!hasPermission(viewerRoles, 'contact-inquiries', 'read')) notFound()

   const params = (await searchParams) ?? {}
   const requestedPage = Number(params.page ?? 1)
   const requested =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
         ? requestedPage
         : 1
   const pageSize = 25
   const [t, total] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminContactInquiries),
      prisma.contactInquiry.count(),
   ])
   const pages = Math.max(1, Math.ceil(total / pageSize))
   const page = Math.min(requested, pages)
   const inquiries = await prisma.contactInquiry.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
   })
   return (
      <main className="space-y-5 py-5 sm:py-6">
         <AdminPageHeader
            title={t('title')}
            description={t('description')}
            actions={
               <ExportMenu
                  count={total}
                  endpoint="/api/admin/contact-inquiries/export"
                  filename="contact-inquiries.csv"
                  label={t('exportCsvCount', { count: String(total) })}
                  formats={['xlsx', 'csv-semicolon', 'csv']}
                  params={{}}
               />
            }
         />
         {inquiries.length > 0 ? (
            <div className="space-y-4">
               {inquiries.map((inquiry) => (
                  <article
                     key={inquiry.id}
                     className="space-y-3 rounded-xl border border-border bg-card p-4"
                  >
                     <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                           <h2 className="font-semibold">{inquiry.subject}</h2>
                           <p className="text-sm text-muted-foreground">
                              {t('name')}: {inquiry.name} ·{' '}
                              {new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
                                 dateStyle: 'medium',
                                 timeStyle: 'short',
                              }).format(inquiry.createdAt)}
                           </p>
                        </div>
                        <InquiryStatusForm
                           id={inquiry.id}
                           initialStatus={inquiry.status}
                           labels={{
                              open: t('open'),
                              inProgress: t('inProgress'),
                              closed: t('closed'),
                              save: t('saveStatus'),
                              updated: t('updated'),
                              failed: t('failed'),
                           }}
                        />
                     </div>
                     <p className="whitespace-pre-wrap">{inquiry.message}</p>
                     <p className="text-sm text-muted-foreground">
                        {inquiry.email ? (
                           <a
                              href={`mailto:${inquiry.email}`}
                              className="underline"
                           >
                              {inquiry.email}
                           </a>
                        ) : null}
                        {inquiry.email && inquiry.phone ? ' · ' : null}
                        {inquiry.phone ? (
                           <a
                              href={`tel:${inquiry.phone}`}
                              className="underline"
                           >
                              {inquiry.phone}
                           </a>
                        ) : null}
                     </p>
                  </article>
               ))}
               {pages > 1 && (
                  <nav aria-label={t('title')} className="flex justify-between">
                     {page > 1 ? (
                        <Link
                           href={`/admin/contact-inquiries?page=${page - 1}`}
                           className="underline"
                        >
                           {t('previous')}
                        </Link>
                     ) : (
                        <span />
                     )}
                     <span>
                        {page} / {pages}
                     </span>
                     {page < pages ? (
                        <Link
                           href={`/admin/contact-inquiries?page=${page + 1}`}
                           className="underline"
                        >
                           {t('next')}
                        </Link>
                     ) : (
                        <span />
                     )}
                  </nav>
               )}
            </div>
         ) : (
            <AdminEmptyState icon={MessageCircleIcon} title={t('empty')} />
         )}
      </main>
   )
}

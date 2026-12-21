import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { rolesOf } from '@/lib/admin-scope'
import { hasPermission } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { MessageCircleIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { InquiryStatusForm } from './status-form'

const X_USER_ID = 'x-user-id' as const
const CONTACT_INQUIRIES = 'contact-inquiries' as const
const READ = 'read' as const
const SORT_DESCENDING = 'desc' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const STRING_FORMATS_XLSX_CSV_S = 'csv' as const
const MEDIUM = 'medium' as const
const SHORT = 'short' as const
const VALUE_ = ' · ' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_contact_inquiries_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'

export default async function ContactInquiriesPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<{ page?: string }> }>) {
   const requestHeaders = await headers()
   const viewerId = requestHeaders.get(X_USER_ID)
   const viewerRoles = viewerId ? await rolesOf(viewerId) : []
   if (!hasPermission(viewerRoles, CONTACT_INQUIRIES, READ)) notFound()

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
      orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_DESCENDING }],
      skip: (page - 1) * pageSize,
      take: pageSize,
   })
   const formatAdminContactInquiriesPageLine135 = () => {
      const formatted = `/admin/contact-inquiries?page=${page - 1}` as const
      return formatted
   }
   const formatAdminContactInquiriesPageLine148 = () => {
      const formatted = `/admin/contact-inquiries?page=${page + 1}` as const
      return formatted
   }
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
                  formats={[XLSX, CSV_SEMICOLON, STRING_FORMATS_XLSX_CSV_S]}
                  params={{}}
               />
            }
         />
         {inquiries.length > 0 ? (
            <div className="space-y-4">
               {inquiries.map((inquiry) => {
                  const formatMailtoLine113 = () => {
                     const formatted = `mailto:${inquiry.email}` as const
                     return formatted
                  }
                  const formatTelLine122 = () => {
                     const formatted = `tel:${inquiry.phone}` as const
                     return formatted
                  }
                  return (
                     <article
                        key={inquiry.id}
                        className="space-y-3 rounded-xl border border-border bg-card p-4"
                     >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                           <div>
                              <h2 className="font-semibold">
                                 {inquiry.subject}
                              </h2>
                              <p className="text-sm text-muted-foreground">
                                 {t('name')}
                                 {runtimeT('textLine71')}
                                 {inquiry.name}
                                 {runtimeT('textLine71_2')}{' '}
                                 {new Intl.DateTimeFormat(
                                    PERSIAN_FORMAT_LOCALE,
                                    {
                                       dateStyle: MEDIUM,
                                       timeStyle: SHORT,
                                    }
                                 ).format(inquiry.createdAt)}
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
                                 href={formatMailtoLine113()}
                                 className="underline"
                              >
                                 {inquiry.email}
                              </a>
                           ) : null}
                           {inquiry.email && inquiry.phone ? VALUE_ : null}
                           {inquiry.phone ? (
                              <a
                                 href={formatTelLine122()}
                                 className="underline"
                              >
                                 {inquiry.phone}
                              </a>
                           ) : null}
                        </p>
                     </article>
                  )
               })}
               {pages > 1 && (
                  <nav aria-label={t('title')} className="flex justify-between">
                     {page > 1 ? (
                        <Link
                           href={formatAdminContactInquiriesPageLine135()}
                           className="underline"
                        >
                           {t('previous')}
                        </Link>
                     ) : (
                        <span />
                     )}
                     <span>
                        {page}
                        {runtimeT('textLine126')}
                        {pages}
                     </span>
                     {page < pages ? (
                        <Link
                           href={formatAdminContactInquiriesPageLine148()}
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

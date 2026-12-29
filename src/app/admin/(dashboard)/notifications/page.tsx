import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { rolesOf } from '@/lib/admin-scope'
import { toFaDigits } from '@/lib/dashboard-range'
import { readCapturedEmail, resolveEmailProvider } from '@/lib/mail'
import { hasPermission } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { readCapturedSms, resolveSmsProvider } from '@/lib/sms'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { tehranWallDate } from '@/lib/tehran-time'
import messages from '@/message/fa.json'
import { format } from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import { MailIcon, SearchXIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import { headers } from 'next/headers'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_NOTIFICATIONS = 'adminNotifications' as const
const VALUE_ = '<' as const
const VALUE__2 = '>' as const
const NBSP = '&nbsp;' as const
const STRING_REPLACE_ALL_AMP = '&amp;' as const
const QUERY_PARAM_SEPARATOR = '&' as const
const X_USER_ID = 'x-user-id' as const
const SETTINGS = 'settings' as const
const READ = 'read' as const
const STRING_CONST_SHOWN_CHANNEL = 'sms' as const
const EMAIL = 'email' as const
const READ_CAPTURED_SMS_50 = 50
const FAKE = 'fake' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const STRING_FORMATS_XLSX_CSV_S = 'csv' as const
const QUERY_MARKER = '?' as const
const PAGE = 'page' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const HH_MM_D_MMMM = 'HH:mm d MMMM' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_notifications_page' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_NOTIFICATIONS,
})

export const dynamic = 'force-dynamic'

/**
 * Everything the fake SMS and email adapters accepted.
 *
 * This screen is the reason the fakes exist. A login code that was "sent" has to
 * be readable by whoever is testing the shop — otherwise the flow can be driven
 * only by reading the database, which is exactly the situation the previous
 * investigation had to brute-force its way out of.
 *
 * Both channels are shown in one list because they are read for the same reason:
 * "what did the customer actually receive?". The channel is a badge, not a
 * filter, until the list is long enough to need one.
 */
/**
 * The readable text of a message body.
 *
 * The email fake stores the whole HTML document — that is what a real send
 * carries, and truncating it at the adapter would hide the layout bugs this screen
 * exists to reveal. Rendering it raw shows `<div dir="rtl" style=…>` in the list,
 * which reads as a bug in the screen rather than as an HTML body.
 *
 * Stripped without a regex on purpose: a pattern like `/<[^>]+>/` against a body
 * an operator does not control is super-linear backtracking waiting to happen, and
 * the linter is right to refuse it. Splitting on `<` is linear and does the job.
 */
function plainText(body: string) {
   if (!body.includes(VALUE_)) return body

   const text = body
      .split(VALUE_)
      /* The first fragment is any text before the first tag; every later one
         starts inside a tag, so the tag name and attributes are dropped. */
      .map((fragment, index) =>
         index === 0 ? fragment : fragment.slice(fragment.indexOf(VALUE__2) + 1)
      )
      .join(' ')
      /* An entity-encoded angle bracket is text, not markup. */
      .replaceAll(NBSP, ' ')
      .replaceAll(STRING_REPLACE_ALL_AMP, QUERY_PARAM_SEPARATOR)

   return text.split(/\s+/).filter(Boolean).join(' ')
}

/**
 * The list shows the newest 50 per channel; the export carries all of them.
 * The count on the export button must be the export's number, not the
 * capped list's, and the cap itself is stated on screen.
 */
function channelTotals(
   shown: string | null,
   counts: {
      smsTotal: number
      emailTotal: number
      smsShown: number
      emailShown: number
   }
) {
   const { smsTotal, emailTotal, smsShown, emailShown } = counts
   let exportTotal = smsTotal + emailTotal
   if (shown === STRING_CONST_SHOWN_CHANNEL) exportTotal = smsTotal
   if (shown === EMAIL) exportTotal = emailTotal
   const capped =
      (shown !== EMAIL && smsTotal > smsShown) ||
      (shown !== STRING_CONST_SHOWN_CHANNEL && emailTotal > emailShown)
   return { exportTotal, capped }
}

interface AdminNotificationsPageProps {
   readonly searchParams: Promise<{ channel?: string }>
}

export default async function AdminNotificationsPage({
   searchParams,
}: Readonly<AdminNotificationsPageProps>) {
   await requireAdminPagePermission('settings')
   const { channel } = await searchParams
   const requestHeaders = await headers()
   const viewerId = requestHeaders.get(X_USER_ID)
   const viewerRoles = viewerId ? await rolesOf(viewerId) : []
   const canExport = hasPermission(viewerRoles, SETTINGS, READ)
   const shown =
      channel === STRING_CONST_SHOWN_CHANNEL || channel === EMAIL
         ? channel
         : null

   const [smsProvider, emailProvider, sms, email, smsTotal, emailTotal] =
      await Promise.all([
         resolveSmsProvider(),
         resolveEmailProvider(),
         readCapturedSms(READ_CAPTURED_SMS_50),
         readCapturedEmail(READ_CAPTURED_SMS_50),
         prisma.capturedMessage.count({
            where: { channel: STRING_CONST_SHOWN_CHANNEL },
         }),
         prisma.capturedMessage.count({ where: { channel: EMAIL } }),
      ])
   const { exportTotal, capped } = channelTotals(shown, {
      smsTotal,
      emailTotal,
      smsShown: sms.length,
      emailShown: email.length,
   })

   const messagesAll = [
      /* `subject` is normalised to null on the SMS side: the union below is read
         the same way for both channels, and a missing key would make every
         access a narrowing problem for no benefit. */
      ...sms.map((row) => ({
         ...row,
         channel: STRING_CONST_SHOWN_CHANNEL,
         subject: null,
      })),
      ...email.map((row) => ({ ...row, channel: EMAIL })),
   ]
      .filter((message) => shown === null || message.channel === shown)
      .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

   const bothFake = smsProvider.name === FAKE && emailProvider.name === FAKE

   return (
      <div className="space-y-5">
         <AdminPageHeader
            title={t('title')}
            description={t('description')}
            actions={
               canExport ? (
                  <ExportMenu
                     count={exportTotal}
                     endpoint="/api/admin/notifications/export"
                     filename="notifications.csv"
                     label={t('exportCsvCount', {
                        count: String(exportTotal),
                     })}
                     formats={[XLSX, CSV_SEMICOLON, STRING_FORMATS_XLSX_CSV_S]}
                     params={{ channel: shown ?? undefined }}
                  />
               ) : undefined
            }
         />

         <div
            className="rounded-lg border border-border bg-card p-4 text-sm"
            role="status"
         >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
               <span className="text-muted-foreground">
                  {t('smsAdapter')}
                  {runtimeT('textLine127')}
               </span>
               <span className="font-mono">{smsProvider.name}</span>
               <span className="text-muted-foreground">
                  {t('emailAdapter')}
                  {runtimeT('textLine130')}
               </span>
               <span className="font-mono">{emailProvider.name}</span>
            </div>
            {bothFake ? (
               <p className="text-muted-foreground mt-3">{t('fakesNote')}</p>
            ) : (
               <p className="text-muted-foreground mt-3">{t('liveNote')}</p>
            )}
            {capped ? (
               <p className="text-muted-foreground mt-2">
                  {t('cappedNote', {
                     shown: String(messagesAll.length),
                     total: String(exportTotal),
                  })}
               </p>
            ) : null}
         </div>

         {/* Two channels, one list until it outgrew a screen: a shop that has
            just placed a dozen orders has a dozen confirmation SMS and one
            login code, and the code is the thing being looked for. */}
         <nav className="flex flex-wrap gap-2" aria-label={t('filterAria')}>
            {(
               [
                  [null, t('all')],
                  [STRING_CONST_SHOWN_CHANNEL, t('onlySms')],
                  [EMAIL, t('onlyEmail')],
               ] as const
            ).map(([value, label]) => {
               const formatChannelLine183 = () => {
                  const formatted = `?channel=${value}` as const
                  return formatted
               }
               return (
                  <Link
                     key={label}
                     href={value ? formatChannelLine183() : QUERY_MARKER}
                     aria-current={shown === value ? PAGE : undefined}
                     className={
                        shown === value
                           ? 'bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-sm'
                           : 'border-border hover:bg-secondary rounded-md border px-3 py-1.5 text-sm'
                     }
                  >
                     {label}
                  </Link>
               )
            })}
         </nav>

         {messagesAll.length === 0 ? (
            <AdminEmptyState
               icon={shown ? SearchXIcon : MailIcon}
               title={shown ? t('emptyFiltered') : t('empty')}
               variant={shown ? NO_RESULTS : NO_DATA}
               action={
                  shown ? (
                     <Button asChild size="sm" variant="outline">
                        <Link href="/admin/notifications">{t('all')}</Link>
                     </Button>
                  ) : undefined
               }
            />
         ) : (
            <ul className="divide-border divide-y rounded-lg border">
               {messagesAll.map((message) => (
                  <li key={message.id} className="space-y-2 p-4">
                     <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span
                           className={
                              message.channel === 'sms'
                                 ? 'bg-secondary rounded px-2 py-0.5 font-mono text-xs'
                                 : 'bg-primary/10 text-primary rounded px-2 py-0.5 font-mono text-xs'
                           }
                        >
                           {message.channel}
                        </span>
                        <span className="font-mono" dir="ltr">
                           {message.recipient}
                        </span>
                        {message.subject ? (
                           <span className="text-muted-foreground truncate">
                              {message.subject}
                           </span>
                        ) : null}
                        <time
                           className="text-muted-foreground ms-auto text-xs"
                           dateTime={message.createdAt.toISOString()}
                        >
                           {toFaDigits(
                              format(
                                 tehranWallDate(message.createdAt),
                                 HH_MM_D_MMMM,
                                 {
                                    locale: faIR,
                                 }
                              )
                           )}
                        </time>
                     </div>
                     <p className="text-sm break-words">
                        {message.channel === EMAIL
                           ? plainText(message.body)
                           : message.body}
                     </p>
                  </li>
               ))}
            </ul>
         )}
      </div>
   )
}

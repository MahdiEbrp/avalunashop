'use client'
import { TicketStatusBadge } from '@/app/(store)/(routes)/profile/tickets/components/ticket-status-badge'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import {
   Card,
   CardContent,
   CardHeader,
   CardTitle,
} from '@/components/admin/ui/card'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { TicketPriority, TicketStatus } from '@/generated/prisma/client'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { SendIcon, ShieldCheckIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

const SHORT = 'short' as const
const BODY = 'body' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const EMPTY_VALUE_MARKER = '—' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_tickets_ticketId_components_thread' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface ThreadMessage {
   id: string
   body: string
   fromStaff: boolean
   createdAt: Date
   author: { name: string | null; email: string | null }
}

export interface AdminTicketDetail {
   id: string
   number: number
   subject: string
   status: TicketStatus
   priority: TicketPriority
   createdAt: Date
   lastMessageAt: Date
   customer: {
      id: string
      name: string | null
      email: string | null
      phone: string | null
   }
   order: { id: string; number: number } | null
   messages: ThreadMessage[]
}

const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const
const STATUSES = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'] as const

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const dateTimeFormat = new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
   dateStyle: SHORT,
   timeStyle: SHORT,
   timeZone: TEHRAN_TIME_ZONE,
})

export function TicketThread({
   ticket,
}: Readonly<{ ticket: AdminTicketDetail }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminTickets)
   const router = useRouter()
   const [pending, startTransition] = useTransition()

   async function send(formData: FormData) {
      /* `FormData.get` returns `string | File | null`. A File has no useful
         string form, so anything that is not a string is treated as empty. */
      const field = formData.get(BODY)
      const body = (typeof field === 'string' ? field : '').trim()
      if (!body) return

      const formatApiAdminTicketsLine84 =
         `/api/admin/tickets/${ticket.id}` as const
      const response = await fetch(formatApiAdminTicketsLine84, {
         method: HTTP_POST_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ body }),
      })

      if (response.ok) {
         startTransition(() => {
            router.refresh()
         })
      }
   }

   async function patch(payload: Record<string, string>) {
      const formatApiAdminTicketsLine98 =
         `/api/admin/tickets/${ticket.id}` as const
      const response = await fetch(formatApiAdminTicketsLine98, {
         method: HTTP_PATCH_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify(payload),
      })

      if (response.ok) {
         startTransition(() => {
            router.refresh()
         })
      }
   }

   const customerLabel =
      ticket.customer.name ??
      ticket.customer.email ??
      ticket.customer.phone ??
      EMPTY_VALUE_MARKER

   return (
      <div className="grid gap-4 lg:grid-cols-(--grid-thread)">
         <Card className="min-w-0">
            <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border">
               <div className="min-w-0">
                  <CardTitle className="truncate text-base">
                     {ticket.subject}
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                     {t('ticketNumber', { number: nf.format(ticket.number) })}
                     {runtimeT('textLine107')} {customerLabel}
                  </p>
               </div>
               <TicketStatusBadge status={ticket.status} />
            </CardHeader>

            <CardContent className="space-y-4 py-4">
               <ol className="space-y-3">
                  {ticket.messages.map((message) => {
                     const author =
                        message.author.name ??
                        message.author.email ??
                        EMPTY_VALUE_MARKER

                     return (
                        <li
                           key={message.id}
                           className={cn(
                              'flex gap-2',
                              message.fromStaff && 'flex-row-reverse'
                           )}
                        >
                           <div
                              className={cn(
                                 'max-w-chat rounded-lg border px-3 py-2 text-sm',
                                 message.fromStaff
                                    ? 'border-brand/25 bg-brand/5'
                                    : 'border-border bg-secondary/40'
                              )}
                           >
                              <div className="mb-1 flex items-center gap-1.5 text-2xs text-muted-foreground">
                                 {message.fromStaff ? (
                                    <ShieldCheckIcon
                                       className="h-3 w-3 text-brand"
                                       aria-hidden="true"
                                    />
                                 ) : null}
                                 <span className="font-medium">{author}</span>
                                 <time
                                    dateTime={message.createdAt.toISOString()}
                                 >
                                    {dateTimeFormat.format(message.createdAt)}
                                 </time>
                              </div>
                              <p className="whitespace-pre-line leading-6">
                                 {message.body}
                              </p>
                           </div>
                        </li>
                     )
                  })}
               </ol>

               <form
                  action={send}
                  className="space-y-2 border-t border-border pt-3"
               >
                  <Textarea
                     name="body"
                     rows={3}
                     required
                     placeholder={t('replyPlaceholder')}
                     aria-label={t('replyLabel')}
                  />
                  <div className="flex justify-end">
                     <Button type="submit" size="sm" disabled={pending}>
                        <SendIcon
                           className="me-1.5 h-4 w-4"
                           aria-hidden="true"
                        />
                        {t('sendReply')}
                     </Button>
                  </div>
               </form>
            </CardContent>
         </Card>

         <aside className="space-y-3">
            <Card>
               <CardHeader className="border-b border-border">
                  <CardTitle className="text-sm">{t('sideStatus')}</CardTitle>
               </CardHeader>
               <CardContent className="space-y-3 py-3">
                  <Select
                     value={ticket.status}
                     onValueChange={(value) => {
                        void patch({ status: value })
                     }}
                  >
                     <SelectTrigger aria-label={t('sideStatus')}>
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        {STATUSES.map((status) => {
                           const formatStatusLine210 = () => {
                              const formatted = `status${status}` as const
                              return formatted
                           }
                           return (
                              <SelectItem key={status} value={status}>
                                 {t(formatStatusLine210())}
                              </SelectItem>
                           )
                        })}
                     </SelectContent>
                  </Select>

                  <Select
                     value={ticket.priority}
                     onValueChange={(value) => {
                        void patch({ priority: value })
                     }}
                  >
                     <SelectTrigger aria-label={t('sidePriority')}>
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        {PRIORITIES.map((priority) => {
                           const formatPriorityLine228 = () => {
                              const formatted = `priority${priority}` as const
                              return formatted
                           }
                           return (
                              <SelectItem key={priority} value={priority}>
                                 {t(formatPriorityLine228())}
                              </SelectItem>
                           )
                        })}
                     </SelectContent>
                  </Select>
               </CardContent>
            </Card>

            <Card>
               <CardHeader className="border-b border-border">
                  <CardTitle className="text-sm">{t('sideCustomer')}</CardTitle>
               </CardHeader>
               <CardContent className="space-y-1.5 py-3 text-xs">
                  <p className="font-medium">{customerLabel}</p>
                  {ticket.customer.email ? (
                     <p className="text-muted-foreground" dir="ltr">
                        {ticket.customer.email}
                     </p>
                  ) : null}
                  {ticket.customer.phone ? (
                     <p className="text-muted-foreground" dir="ltr">
                        {ticket.customer.phone}
                     </p>
                  ) : null}
                  {ticket.order ? (
                     <Badge tone="info">
                        {t('orderNumber', {
                           number: nf.format(ticket.order.number),
                        })}
                     </Badge>
                  ) : null}
               </CardContent>
            </Card>
         </aside>
      </div>
   )
}

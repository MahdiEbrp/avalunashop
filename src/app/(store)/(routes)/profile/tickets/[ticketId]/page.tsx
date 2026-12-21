'use client'

import { TicketStatusBadge } from '@/app/(store)/(routes)/profile/tickets/components/ticket-status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { Textarea } from '@/components/ui/textarea'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { format } from 'date-fns-jalali'
import { SendIcon, ShieldCheckIcon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { type SyntheticEvent, useEffect, useRef, useState } from 'react'

import { UserCombobox } from '../../components/switcher'

const HTTP_NOT_FOUND_STATUS = 404
const NEAREST = 'nearest' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const CLOSED_2 = 'CLOSED' as const
const OPEN_2 = 'OPEN' as const
const STRING_FORMAT_NEW_DATE_TICKET = 'PP' as const
const PP_HH_MM = 'PP HH:mm' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_profile_tickets_ticketId_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface ThreadMessage {
   id: string
   body: string
   fromStaff: boolean
   createdAt: string
}

interface TicketDetail {
   id: string
   number: number
   subject: string
   status: 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED'
   priority: string
   createdAt: string
   order: { id: string; number: number } | null
   messages: ThreadMessage[]
}

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export default function TicketThreadPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.profileTickets)
   const { authenticated } = useAuthenticated()
   const params = useParams<{ ticketId: string }>()
   const router = useRouter()
   const [ticket, setTicket] = useState<TicketDetail | null>(null)
   const [missing, setMissing] = useState(false)
   const [body, setBody] = useState('')
   const [sending, setSending] = useState(false)
   const endRef = useRef<HTMLDivElement>(null)

   const ticketId = params.ticketId

   useEffect(() => {
      if (!authenticated || !ticketId) return

      async function getTicket() {
         const formatApiTicketsLine73 = `/api/tickets/${ticketId}` as const
         const response = await fetch(formatApiTicketsLine73, {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (response.status === HTTP_NOT_FOUND_STATUS) {
            setMissing(true)
            return
         }
         setTicket((await response.json()) as TicketDetail)
      }

      void getTicket().catch(() => {
         setMissing(true)
      })
   }, [authenticated, ticketId])

   useEffect(() => {
      endRef.current?.scrollIntoView({ block: NEAREST })
   }, [ticket?.messages.length])

   async function send(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      const text = body.trim()
      if (!text || sending) return

      setSending(true)
      try {
         const formatApiTicketsLine99 = () => {
            const formatted = `/api/tickets/${ticketId}` as const
            return formatted
         }
         const response = await fetch(formatApiTicketsLine99(), {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ body: text }),
         })

         if (response.ok) {
            setBody('')
            router.refresh()
            const formatApiTicketsLine108 = () => {
               const formatted = `/api/tickets/${ticketId}` as const
               return formatted
            }
            const refreshed = await fetch(formatApiTicketsLine108(), {
               cache: FETCH_CACHE_NO_STORE,
            })
            if (refreshed.ok) {
               setTicket((await refreshed.json()) as TicketDetail)
            }
         }
      } finally {
         setSending(false)
      }
   }

   /* The customer owns two moves: close their own question, and reopen it. An
      agent decides when it is *resolved*; the customer only says "done". */
   async function setStatus(status: 'OPEN' | 'CLOSED') {
      const ticketStatusUrl = `/api/tickets/${ticketId}`
      const response = await fetch(ticketStatusUrl, {
         method: HTTP_PATCH_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ status }),
      })

      if (response.ok && ticket) {
         setTicket({ ...ticket, status })
      }
   }

   if (!authenticated) return null

   if (missing) {
      return (
         <div className="pb-8" dir="rtl">
            <UserCombobox initialValue="/profile/tickets" />
            <Card className="mt-4">
               <CardContent className="py-10 text-center">
                  <p className="font-semibold">{t('notFoundTitle')}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                     {t('notFoundDesc')}
                  </p>
               </CardContent>
            </Card>
         </div>
      )
   }

   if (!ticket) {
      return (
         <Card variant="muted" className="my-4">
            <CardContent className="flex min-h-48 items-center justify-center">
               <Loader />
            </CardContent>
         </Card>
      )
   }

   const formatLine196 = () => {
      const formatted = ` · ${t('orderNumber', {
         number: nf.format(ticket.order?.number ?? 0),
      })}` as const
      return formatted
   }
   return (
      <div className="pb-8" dir="rtl">
         <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <UserCombobox initialValue="/profile/tickets" />
            <div className="flex items-center gap-2">
               <TicketStatusBadge
                  status={ticket.status}
                  namespace="profileTickets"
               />
               {ticket.status === CLOSED_2 ? (
                  <Button
                     variant="outline"
                     size="sm"
                     onClick={() => void setStatus(OPEN_2)}
                  >
                     {t('reopen')}
                  </Button>
               ) : (
                  <Button
                     variant="outline"
                     size="sm"
                     onClick={() => void setStatus(CLOSED_2)}
                  >
                     {t('close')}
                  </Button>
               )}
            </div>
         </div>

         <Card>
            <CardContent className="space-y-4 py-4">
               <div>
                  <h1 className="text-base font-semibold">{ticket.subject}</h1>
                  <p className="mt-1 text-2xs text-muted-foreground">
                     {t('ticketNumber', { number: nf.format(ticket.number) })}
                     {runtimeT('textLine176')}{' '}
                     {format(
                        new Date(ticket.createdAt),
                        STRING_FORMAT_NEW_DATE_TICKET
                     )}
                     {ticket.order ? formatLine196() : ''}
                  </p>
               </div>

               <ol className="space-y-3 border-t border-border pt-3">
                  {ticket.messages.map((message) => (
                     <li key={message.id} className="flex">
                        <div
                           className={cn(
                              'max-w-chat rounded-lg border px-3 py-2 text-sm',
                              message.fromStaff
                                 ? 'border-brand/25 bg-brand/5'
                                 : 'border-border bg-secondary/40'
                           )}
                        >
                           <div className="mb-1 flex items-center gap-1 text-2xs text-muted-foreground">
                              {message.fromStaff ? (
                                 <ShieldCheckIcon
                                    className="h-3 w-3 text-brand"
                                    aria-hidden="true"
                                 />
                              ) : null}
                              <span className="font-medium">
                                 {message.fromStaff
                                    ? t('supportName')
                                    : t('you')}
                              </span>
                              <time dateTime={message.createdAt}>
                                 {format(new Date(message.createdAt), PP_HH_MM)}
                              </time>
                           </div>
                           <p className="whitespace-pre-line leading-6">
                              {message.body}
                           </p>
                        </div>
                     </li>
                  ))}
                  <div ref={endRef} />
               </ol>

               <form
                  onSubmit={(event) => void send(event)}
                  className="space-y-2 border-t border-border pt-3"
               >
                  <Textarea
                     value={body}
                     onChange={(event) => {
                        setBody(event.target.value)
                     }}
                     rows={3}
                     required
                     placeholder={t('replyPlaceholder')}
                     aria-label={t('replyPlaceholder')}
                  />
                  <div className="flex justify-end">
                     <Button type="submit" size="sm" disabled={sending}>
                        <SendIcon
                           className="me-1.5 h-4 w-4"
                           aria-hidden="true"
                        />
                        {t('send')}
                     </Button>
                  </div>
               </form>
            </CardContent>
         </Card>
      </div>
   )
}

'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { TicketStatusBadge } from '@/app/(store)/(routes)/profile/tickets/components/ticket-status-badge'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { format } from 'date-fns-jalali'
import { ChevronLeftIcon, MessageSquarePlusIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { UserCombobox } from '../components/switcher'

interface TicketListItem {
   id: string
   number: number
   subject: string
   status: 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED'
   priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
   lastMessageAt: string
   unreadCount: number
}

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export default function MyTicketsPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.profileTickets)
   const { authenticated } = useAuthenticated()
   const [tickets, setTickets] = useState<TicketListItem[] | null>(null)
   const pathname = usePathname()

   useEffect(() => {
      async function getTickets() {
         try {
            const response = await fetch('/api/tickets', {
               method: 'GET',
               cache: FETCH_CACHE_NO_STORE,
            })
            const result = (await response.json()) as {
               tickets: TicketListItem[]
            }
            setTickets(result.tickets ?? [])
         } catch (error) {
            console.error({ error })
            setTickets([])
         }
      }

      if (authenticated) void getTickets()
   }, [authenticated])

   function renderContent() {
      if (!authenticated) return null

      if (tickets === null) {
         return (
            <Card variant="muted" className="my-4">
               <CardContent className="flex min-h-48 items-center justify-center">
                  <Loader />
               </CardContent>
            </Card>
         )
      }

      if (tickets.length === 0) {
         return (
            <Card className="my-4">
               <CardContent className="py-10 text-center">
                  <p className="font-semibold">{t('emptyTitle')}</p>
                  <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                     {t('emptyDesc')}
                  </p>
                  <Button asChild className="mt-5">
                     <Link href="/profile/tickets/new">
                        <MessageSquarePlusIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                        {t('newTicket')}
                     </Link>
                  </Button>
               </CardContent>
            </Card>
         )
      }

      return (
         <Card className="my-4">
            <CardContent className="p-0">
               <ul className="divide-y divide-border">
                  {tickets.map((ticket) => (
                     <li key={ticket.id}>
                        <Link
                           href={`/profile/tickets/${ticket.id}`}
                           className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/40"
                        >
                           <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                 <span className="truncate text-sm font-medium">
                                    {ticket.subject}
                                 </span>
                                 {ticket.unreadCount > 0 ? (
                                    <Badge tone="brand">
                                       {nf.format(ticket.unreadCount)}
                                    </Badge>
                                 ) : null}
                              </div>
                              <p className="mt-1 text-2xs text-muted-foreground">
                                 {t('ticketNumber', {
                                    number: nf.format(ticket.number),
                                 })}{' '}
                                 · {format(new Date(ticket.lastMessageAt), 'PP')}
                              </p>
                           </div>
                           <TicketStatusBadge
                              status={ticket.status}
                              namespace="profileTickets"
                           />
                           <ChevronLeftIcon
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                           />
                        </Link>
                     </li>
                  ))}
               </ul>
            </CardContent>
         </Card>
      )
   }

   return (
      <div className="pb-8" dir="rtl">
         <div className="mb-4 flex items-center justify-between">
            <UserCombobox initialValue={pathname} />
            <Button asChild variant="outline" size="sm">
               <Link href="/profile/tickets/new">{t('newTicket')}</Link>
            </Button>
         </div>
         {renderContent()}
      </div>
   )
}

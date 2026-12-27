import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { TicketThread } from './components/thread'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function AdminTicketPage({
   params,
}: Readonly<{ params: Promise<{ ticketId: string }> }>) {
   await requireAdminPagePermission('tickets')
   const { ticketId } = await params
   const t = await getTranslations(MESSAGE_NAMESPACE.adminTickets)

   const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
         id: true,
         number: true,
         subject: true,
         status: true,
         priority: true,
         createdAt: true,
         lastMessageAt: true,
         customer: {
            select: { id: true, name: true, email: true, phone: true },
         },
         order: { select: { id: true, number: true } },
         messages: {
            orderBy: { createdAt: SORT_ASCENDING },
            select: {
               id: true,
               body: true,
               fromStaff: true,
               createdAt: true,
               author: { select: { name: true, email: true } },
            },
         },
      },
   })

   if (!ticket) notFound()

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('detailTitle')}
            description={t('detailDescription')}
            backHref="/admin/tickets"
            backLabel={t('backToQueue')}
         />

         <TicketThread ticket={ticket} />
      </div>
   )
}

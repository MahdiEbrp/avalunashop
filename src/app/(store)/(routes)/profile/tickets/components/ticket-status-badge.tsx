import { Badge } from '@/components/admin/ui/badge'
import type { TicketStatus } from '@/generated/prisma/client'
import { useTranslations } from 'next-intl'

/* Fully-typed maps rather than `as const`: the value is a translation key and
   a badge tone, and a mapped type indexes with the status directly instead of
   needing an assertion at every use. */
const STATUS_KEYS: Record<TicketStatus, string> = {
   OPEN: 'statusOPEN',
   PENDING: 'statusPENDING',
   RESOLVED: 'statusRESOLVED',
   CLOSED: 'statusCLOSED',
}

const STATUS_TONE: Record<TicketStatus, 'danger' | 'warning' | 'success' | 'neutral'> =
   {
      OPEN: 'danger',
      PENDING: 'warning',
      RESOLVED: 'success',
      CLOSED: 'neutral',
   }

/**
 * One status pill for both sides of the desk.
 *
 * The admin table, the admin thread and the customer's ticket list all show
 * the same four states; three copies of the tone map drifted the first time a
 * state was renamed. The label comes from `adminTickets` for staff and from
 * `profileTickets` for customers, which is why only the tone lives here.
 */
export function TicketStatusBadge({
   status,
   namespace = 'adminTickets',
}: Readonly<{
   status: TicketStatus
   namespace?: 'adminTickets' | 'profileTickets'
}>) {
   const t = useTranslations(namespace)

   return <Badge tone={STATUS_TONE[status]}>{t(STATUS_KEYS[status])}</Badge>
}

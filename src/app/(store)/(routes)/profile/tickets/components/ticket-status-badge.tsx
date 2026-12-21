import { Badge } from '@/components/admin/ui/badge'
import type { TicketStatus } from '@/generated/prisma/client'
import { useTranslations } from 'next-intl'

const MESSAGE_NAMESPACE_ADMINTICKETS = 'adminTickets' as const

/* `satisfies` proves every status has an entry; `as const` keeps the values
   literal, which is what `t()` requires. The map's keys are exactly the enum's,
   so it indexes with `status` directly — no assertion. */
const STATUS_KEYS = {
   OPEN: 'statusOPEN',
   PENDING: 'statusPENDING',
   RESOLVED: 'statusRESOLVED',
   CLOSED: 'statusCLOSED',
} as const satisfies Record<TicketStatus, string>

const STATUS_TONE = {
   OPEN: 'danger',
   PENDING: 'warning',
   RESOLVED: 'success',
   CLOSED: 'neutral',
} as const satisfies Record<
   TicketStatus,
   'danger' | 'warning' | 'success' | 'neutral'
>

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
   namespace = MESSAGE_NAMESPACE_ADMINTICKETS,
}: Readonly<{
   status: TicketStatus
   namespace?: 'adminTickets' | 'profileTickets'
}>) {
   const t = useTranslations(namespace)

   return <Badge tone={STATUS_TONE[status]}>{t(STATUS_KEYS[status])}</Badge>
}

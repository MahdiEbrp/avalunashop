import { Badge } from '@/components/admin/ui/badge'
import type { TicketStatus } from '@/generated/prisma/client'
import { useTranslations } from 'next-intl'

/* Keys, not a mapped record: `TicketStatus` and the message catalogue are both
   open unions, and indexing a literal-keyed record with one is what makes the
   two fail to line up. A key map plus a typed lookup holds in both. */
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
} as const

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

   const key = status as keyof typeof STATUS_KEYS
   const tone = status as keyof typeof STATUS_TONE

   return <Badge tone={STATUS_TONE[tone]}>{t(STATUS_KEYS[key])}</Badge>
}

import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_ORDERSTATUS = 'orderStatus' as const
const CONTRACT_PENDINGPAYMENT = 'PendingPayment' as const
const CONTRACT_PROCESSING = 'Processing' as const
const CONTRACT_SHIPPED = 'Shipped' as const
const CONTRACT_DELIVERED = 'Delivered' as const
const CONTRACT_RETURNPROCESSING = 'ReturnProcessing' as const
const CONTRACT_RETURNCOMPLETED = 'ReturnCompleted' as const
const CONTRACT_CANCELLED = 'Cancelled' as const
const CONTRACT_REFUNDPROCESSING = 'RefundProcessing' as const
const CONTRACT_REFUNDCOMPLETED = 'RefundCompleted' as const
const CONTRACT_DENIED = 'Denied' as const

export const ORDER_STATUSES = [
   'PendingPayment',
   'Processing',
   'Shipped',
   'Delivered',
   'ReturnProcessing',
   'ReturnCompleted',
   'Cancelled',
   'RefundProcessing',
   'RefundCompleted',
   'Denied',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

const statusT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_ORDERSTATUS,
})

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
   PendingPayment: statusT(CONTRACT_PENDINGPAYMENT),
   Processing: statusT(CONTRACT_PROCESSING),
   Shipped: statusT(CONTRACT_SHIPPED),
   Delivered: statusT(CONTRACT_DELIVERED),
   ReturnProcessing: statusT(CONTRACT_RETURNPROCESSING),
   ReturnCompleted: statusT(CONTRACT_RETURNCOMPLETED),
   Cancelled: statusT(CONTRACT_CANCELLED),
   RefundProcessing: statusT(CONTRACT_REFUNDPROCESSING),
   RefundCompleted: statusT(CONTRACT_REFUNDCOMPLETED),
   Denied: statusT(CONTRACT_DENIED),
}

/**
 * Payment, cancellation and refund states are controlled by their own
 * verified workflows. This admin workflow only advances physical fulfilment.
 */
export function getNextOrderStatuses(status: string): OrderStatus[] {
   switch (status) {
      case CONTRACT_PROCESSING: {
         return [CONTRACT_SHIPPED]
      }
      case CONTRACT_SHIPPED: {
         return [CONTRACT_DELIVERED]
      }
      default: {
         return []
      }
   }
}

export function canTransitionOrderStatus(
   current: string,
   next: OrderStatus
): boolean {
   return getNextOrderStatuses(current).includes(next)
}

/** Statuses after which fulfilment is over; shipment editing is closed. */
export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = [
   CONTRACT_CANCELLED,
   CONTRACT_REFUNDCOMPLETED,
   CONTRACT_RETURNCOMPLETED,
   CONTRACT_DENIED,
]

export function isTerminalOrderStatus(status: string): boolean {
   return (TERMINAL_ORDER_STATUSES as readonly string[]).includes(status)
}

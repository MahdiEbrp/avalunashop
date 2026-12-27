import { ORDER_EVENT_LABELS, type OrderEventType } from '@/lib/order-events'

export interface OrderTimelineEvent {
   id: string
   type: string
   actorLabel: string | null
   note: string | null
   createdAt: Date | string
}

/** Immutable order lifecycle timeline, shared by admin + customer detail. */
export function OrderTimeline({
   events,
}: Readonly<{ events: OrderTimelineEvent[] }>) {
   return (
      <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
         <h2 className="mb-4 font-bold">روند سفارش</h2>
         {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">
               برای این سفارش هنوز رویدادی ثبت نشده است.
            </p>
         ) : (
            <ol className="relative space-y-4 border-s border-border ps-5">
               {events.map((event) => (
                  <li key={event.id} className="relative min-w-0">
                     <span
                        className="absolute top-1.5 -start-6 size-2.5 rounded-full bg-digikala"
                        aria-hidden
                     />
                     <p className="font-medium break-words">
                        {ORDER_EVENT_LABELS[event.type as OrderEventType] ??
                           event.type}
                     </p>
                     {event.note ? (
                        <p className="mt-0.5 text-sm text-muted-foreground break-words">
                           {event.note}
                        </p>
                     ) : null}
                     <p className="mt-1 text-xs text-muted-foreground">
                        {new Intl.DateTimeFormat('fa-IR', {
                           dateStyle: 'medium',
                           timeStyle: 'short',
                           timeZone: 'Asia/Tehran',
                        }).format(new Date(event.createdAt))}
                        {event.actorLabel ? ` — ${event.actorLabel}` : ''}
                     </p>
                  </li>
               ))}
            </ol>
         )}
      </section>
   )
}

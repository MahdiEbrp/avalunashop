'use client'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Bell, CheckCheck } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

export interface NotificationItem {
   id: string
   title: string | null
   content: string
   href: string | null
   isRead: boolean
   createdAt: string
}

function useNotifications(endpoint: string) {
   const [items, setItems] = React.useState<NotificationItem[]>([])
   const [unread, setUnread] = React.useState(0)
   const [loading, setLoading] = React.useState(true)

   const load = React.useCallback(async () => {
      try {
         const response = await fetch(endpoint, { cache: 'no-store' })
         if (!response.ok) return
         const data = (await response.json()) as {
            items: NotificationItem[]
            unread: number
         }
         setItems(data.items)
         setUnread(data.unread)
      } catch {
         /* Bell stays quiet on a network blip. */
      } finally {
         setLoading(false)
      }
   }, [endpoint])

   React.useEffect(() => {
      React.startTransition(() => {
         void load()
      })
      const timer = setInterval(() => {
         void load()
      }, 60_000)
      return () => {
         clearInterval(timer)
      }
   }, [load])

   const mark = React.useCallback(
      async (body: { id?: string; all?: boolean }) => {
         const response = await fetch(endpoint, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            cache: 'no-store',
         })
         if (!response.ok) return
         const data = (await response.json()) as {
            items: NotificationItem[]
            unread: number
         }
         setItems(data.items)
         setUnread(data.unread)
      },
      [endpoint]
   )

   return { items, unread, mark, loading }
}

function formatWhen(iso: string) {
   return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
   }).format(new Date(iso))
}

/** Bell with unread badge; links to the full centre. */
export function NotificationBell({
   endpoint,
   centerHref,
}: Readonly<{ endpoint: string; centerHref: string }>) {
   const { unread } = useNotifications(endpoint)
   return (
      <Link
         href={centerHref}
         aria-label={
            unread > 0 ? `اعلان‌ها، ${unread} خوانده‌نشده` : 'اعلان‌ها'
         }
         className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
         <Bell className="size-5" aria-hidden />
         {unread > 0 ? (
            <span className="absolute -top-0.5 -end-0.5 flex min-w-5 items-center justify-center rounded-full bg-digikala px-1 text-2xs font-bold text-digikala-foreground">
               {unread.toLocaleString('fa-IR')}
            </span>
         ) : null}
      </Link>
   )
}

/** Full notification centre list with mark-read. */
export function NotificationCenter({
   endpoint,
}: Readonly<{ endpoint: string }>) {
   const { items, unread, mark, loading } = useNotifications(endpoint)
   let body: React.ReactNode
   if (loading) {
      body = (
         <div
            className="space-y-2"
            aria-busy="true"
            aria-label="در حال بارگذاری اعلان‌ها"
         >
            {[0, 1, 2].map((row) => (
               <div
                  key={row}
                  className="animate-pulse rounded-2xl border border-border bg-card p-4"
               >
                  <div className="h-4 w-2/3 rounded bg-muted" />
                  <div className="mt-2 h-3 w-1/3 rounded bg-muted" />
               </div>
            ))}
         </div>
      )
   } else if (items.length === 0) {
      body = (
         <p className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            هنوز اعلانی ندارید. هر اتفاقی برای سفارش بیفتد — از ثبت تا تحویل یا
            بازگشت وجه — همین‌جا می‌بینید.
         </p>
      )
   } else {
      body = (
         <ul className="space-y-2">
            {items.map((item) => (
               <li key={item.id}>
                  <Link
                     href={item.href ?? '#'}
                     onClick={() => void mark({ id: item.id })}
                     className={cn(
                        'block min-w-0 rounded-2xl border border-border p-4 transition-colors hover:bg-secondary',
                        item.isRead ? 'bg-card' : 'bg-secondary/60'
                     )}
                  >
                     <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0 font-bold break-words">
                           {item.title ?? item.content}
                        </span>
                        {item.isRead ? null : (
                           <span
                              className="mt-1.5 size-2.5 shrink-0 rounded-full bg-digikala"
                              aria-label="خوانده‌نشده"
                           />
                        )}
                     </span>
                     <span className="mt-1 block text-sm text-muted-foreground break-words">
                        {item.content}
                     </span>
                     <span className="mt-2 block text-xs text-muted-foreground">
                        {formatWhen(item.createdAt)}
                     </span>
                  </Link>
               </li>
            ))}
         </ul>
      )
   }
   return (
      <section className="mx-auto w-full max-w-3xl min-w-0">
         <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold">
               اعلان‌های سفارش
               {unread > 0 ? (
                  <span className="ms-2 rounded-full bg-digikala px-2 py-0.5 text-xs font-bold text-digikala-foreground">
                     {unread.toLocaleString('fa-IR')} خوانده‌نشده
                  </span>
               ) : null}
            </h1>
            {unread > 0 ? (
               <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void mark({ all: true })}
               >
                  <CheckCheck className="size-4" aria-hidden />
                  خواندن همه
               </Button>
            ) : null}
         </div>
         {body}
      </section>
   )
}

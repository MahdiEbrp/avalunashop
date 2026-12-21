'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { Card, CardContent } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { format } from 'date-fns-jalali'
import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { UserCombobox } from '../components/switcher'
import type { OrderColumn } from './components/table'
import { OrdersTable } from './components/table'

interface OrderListItem {
   id: string
   number: number
   createdAt: string
   payable: number
   isPaid: boolean
}

const money = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export default function UserPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const { authenticated } = useAuthenticated()
   const [orders, setOrders] = useState<OrderColumn[] | null>(null)
   const pathname = usePathname()

   useEffect(() => {
      async function getOrders() {
         try {
            const response = await fetch('/api/orders', {
               method: 'GET',
               cache: FETCH_CACHE_NO_STORE,
            })
            const result = (await response.json()) as OrderListItem[]
            const formatted: OrderColumn[] = result.map((order) => ({
               id: order.id,
               number: `#${money.format(order.number)}`,
               createdAt: format(new Date(order.createdAt), 'PP'),
               payable: commonT('toman', {
                  amount: money.format(Math.round(order.payable)),
               }),
               isPaid: order.isPaid,
            }))
            setOrders(formatted)
         } catch (error) {
            console.error({ error })
         }
      }

      if (authenticated) void getOrders()
   }, [authenticated, commonT])

   function renderOrdersContent() {
      const resolvedOrders = authenticated ? orders : []
      if (resolvedOrders === null) {
         return (
            <Card variant="muted" className="my-4">
               <CardContent className="flex min-h-48 items-center justify-center">
                  <Loader />
               </CardContent>
            </Card>
         )
      }
      if (resolvedOrders.length === 0) {
         return (
            <Card className="my-4">
               <CardContent className="py-10 text-center">
                  <p className="font-semibold">{t('noOrdersTitle')}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                     {t('noOrdersDesc')}
                  </p>
               </CardContent>
            </Card>
         )
      }
      return <OrdersTable data={resolvedOrders} />
   }

   return (
      <div className="pb-8" dir="rtl">
         <div className="mb-4 flex items-center justify-between">
            <UserCombobox initialValue={pathname} />
         </div>
         {renderOrdersContent()}
      </div>
   )
}

import { OrderTimeline } from '@/components/notifications/order-timeline'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import {
   Accordion,
   AccordionContent,
   AccordionItem,
   AccordionTrigger,
} from '@/components/admin/ui/accordion'
import { Card, CardContent, CardFooter } from '@/components/admin/ui/card'
import { readAddressSnapshot } from '@/lib/address-snapshot'
import prisma from '@/lib/prisma'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { OrderForm } from './components/order-form'
import { RefundPanel } from './components/refund-panel'

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_orders_orderId_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'

const ProductPage = async ({
   params,
}: {
   params: Promise<{ orderId: string }>
}) => {
   const [{ orderId }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.adminOrders),
   ])

   const order = await prisma.order.findUnique({
      where: {
         id: orderId,
      },
      include: {
         address: true,
         discountCode: true,
         user: {
            include: {
               addresses: true,
               payments: true,
               orders: true,
            },
         },
         payments: {
            include: {
               provider: true,
            },
         },
         orderItems: {
            include: {
               product: {
                  include: {
                     brand: true,
                     categories: true,
                  },
               },
            },
         },
         refund: true,
         events: { orderBy: { createdAt: 'asc' } },
      },
   })

   if (!order) notFound()
   const addressSnapshot = readAddressSnapshot(order.shippingAddressSnapshot)

   function UserCard() {
      const formatAdminUsersLine117 = () => {
         const formatted = `/admin/users/${order?.user?.id}` as const
         return formatted
      }
      return (
         <Card className="my-4 p-2 bg-muted-foreground/5">
            <CardContent>
               <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="item-2">
                     <AccordionTrigger>
                        <div className="block">
                           <h2 className="text-lg font-bold tracking-normal text-start">
                              {t('customerInfoTitle')}
                           </h2>
                           <p className="text-sm font-light text-foreground/70">
                              {t('customerInfoDesc')}
                           </p>
                        </div>
                     </AccordionTrigger>
                     <AccordionContent>
                        <div className="block space-y-4">
                           <div className="grid w-full items-center">
                              <h3>{t('fullName')}</h3>
                              <p className="text-muted-foreground">
                                 {order?.user?.name}
                              </p>
                           </div>
                           <div className="grid w-full items-center">
                              <h3>{t('email')}</h3>
                              <p className="text-muted-foreground">
                                 {order?.user?.email}
                              </p>
                           </div>
                           <div className="grid w-full items-center">
                              <h3>{t('phone')}</h3>
                              <p className="text-muted-foreground">
                                 {order?.user?.phone}
                              </p>
                           </div>
                        </div>
                     </AccordionContent>
                  </AccordionItem>
               </Accordion>
            </CardContent>
            <CardFooter>
               <Link
                  href={formatAdminUsersLine117()}
                  className="text-sm underline text-muted-foreground transition-colors hover:text-primary"
               >
                  {t('viewCustomerProfile')}
               </Link>
            </CardFooter>
         </Card>
      )
   }

   function RefundCard() {
      /* Only rendered when a refund exists: the API refuses to create one from
         here, and an empty panel would suggest otherwise. `order` is narrowed
         by `renderOrder` above, so only the refund check is real. */
      /* v8 ignore next */
      if (!order?.refund) return null

      return (
         <Card className="my-4 p-2">
            <CardContent>
               <RefundPanel
                  orderId={order.id}
                  orderStatus={order.status}
                  refund={{
                     id: order.refund.id,
                     amount: order.refund.amount,
                     reason: order.refund.reason,
                     createdAt: order.refund.createdAt.toISOString(),
                     updatedAt: order.refund.updatedAt.toISOString(),
                  }}
               />
            </CardContent>
         </Card>
      )
   }

   function EditOrderCard() {
      return (
         <Card className="my-4 p-2">
            <CardContent>
               <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="item-2">
                     <AccordionTrigger>
                        <div className="block">
                           <h2 className="text-lg font-bold tracking-normal text-start">
                              {t('manageStatusTitle')}
                           </h2>
                           <p className="text-sm font-light text-foreground/70">
                              {t('manageStatusDesc')}
                           </p>
                        </div>
                     </AccordionTrigger>
                     <AccordionContent>
                        <OrderForm initialData={order} />
                     </AccordionContent>
                  </AccordionItem>
               </Accordion>
            </CardContent>
         </Card>
      )
   }

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <div className="flex items-center justify-between">
               <AdminPageHeader
                  title={t('detailTitle')}
                  description={t('detailDesc')}
               />
            </div>
            <section className="space-y-2 rounded-xl border p-4">
               <h2 className="font-bold">{runtimeT('textLine182')}</h2>
               {addressSnapshot ? (
                  <>
                     <p>
                        {addressSnapshot.province}
                        {runtimeT('textLine186')}
                        {addressSnapshot.city}
                        {runtimeT('textLine186_2')} {addressSnapshot.address}
                     </p>
                     <p>
                        {addressSnapshot.postalCode}
                        {runtimeT('textLine190')}
                        {addressSnapshot.phone}
                     </p>
                  </>
               ) : (
                  <p>{runtimeT('textLine194')}</p>
               )}
            </section>
            <OrderTimeline events={order.events} />
            {UserCard()}
            {RefundCard()}
            {EditOrderCard()}
         </div>
      </div>
   )
}

export default ProductPage

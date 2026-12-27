import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Separator } from '@/components/admin/ui/separator'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function PaymentPage({
   params,
}: Readonly<{
   params: Promise<{ paymentId: string }>
}>) {
   await requireAdminPagePermission('payments')
   const [{ paymentId }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.adminPayments),
   ])

   const payment = await prisma.payment.findUnique({
      where: {
         id: paymentId,
      },
      include: {
         provider: true,
         user: true,
      },
   })

   if (!payment) {
      return (
         <div className="block space-y-4 my-6">
            <AdminPageHeader
               title={t('detailTitle')}
               description={t('notFoundDesc')}
            />
            <Separator />
         </div>
      )
   }

   return (
      <div className="block space-y-4 my-6">
         <AdminPageHeader
            title={t('detailTitle')}
            description={t('detailDesc')}
         />
         <Separator />
      </div>
   )
}

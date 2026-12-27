import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { notFound } from 'next/navigation'

import { ShippingForm } from '../components/shipping-form'

const CONTRACT_CARRIERCALCULATED = 'CarrierCalculated' as const

export const dynamic = 'force-dynamic'

export default async function EditShippingPage({
   params,
}: Readonly<{ params: Promise<{ methodId: string }> }>) {
   await requireAdminPagePermission('shipping-methods')
   const { methodId } = await params
   const method = await prisma.shippingMethod.findUnique({
      where: { id: methodId },
      select: {
         id: true,
         code: true,
         title: true,
         description: true,
         type: true,
         amount: true,
         freeAbove: true,
         sortOrder: true,
         allowedCities: true,
         allowedProvinceIds: true,
         allowedCityIds: true,
      },
   })
   if (!method || method.type === CONTRACT_CARRIERCALCULATED) notFound()

   return <ShippingForm initialData={{ ...method, type: method.type }} />
}

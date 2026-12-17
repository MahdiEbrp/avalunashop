import prisma from '@/lib/prisma'
import type { CarrierCode } from '@/lib/providers/shipping-carrier'

export async function carrierCityCode(
   carrierCode: CarrierCode,
   cityId: string
) {
   const mapping = await prisma.carrierCityMapping.findUnique({
      where: { carrierCode_cityId: { carrierCode, cityId } },
      select: { code: true },
   })
   return mapping?.code ?? null
}

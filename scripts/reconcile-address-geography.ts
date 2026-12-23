import 'dotenv/config'

import { Prisma } from '../src/generated/prisma/client'
import { resolveLocation } from '../src/lib/geography'
import prisma from '../src/lib/prisma'

// Explicit opt-in; never imported by the app or run during deployment.
// Reports only IDs and matching status, never street/phone/postcode PII.
export async function reconcileAddressGeography() {
   const apply = process.argv.includes('--apply')
   if (!process.argv.includes('--dry-run') && !apply)
      throw new Error('Use --dry-run first, then --apply after review')
   if (apply && !process.argv.includes('--reviewed'))
      throw new Error('Review dry-run output and pass --reviewed')
   try {
      let cursor: string | undefined
      let matched = 0,
         unresolved = 0,
         updated = 0
      for (;;) {
         const batch = await prisma.address.findMany({
            take: 200,
            orderBy: { id: 'asc' },
            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
         })
         if (batch.length === 0) break
         for (const address of batch) {
            const location = resolveLocation({
               city: address.city,
               provinceId: address.provinceId ?? undefined,
               cityId: address.cityId ?? undefined,
            })
            const result = await reconcileOne(address, location, apply)
            if (result.matched) matched++
            else unresolved++
            updated = updated + Number(result.updated)
         }
         cursor = batch.at(-1)?.id
      }
      // Historical order snapshots cannot be reconstructed from mutable current addresses.
      const historicalWithoutSnapshot = await prisma.order.count({
         where: { shippingAddressSnapshot: { equals: Prisma.DbNull } },
      })
      console.log(
         JSON.stringify({
            dryRun: !apply,
            matched,
            unresolved,
            updated,
            historicalWithoutSnapshot,
            historicalPolicy: 'DO_NOT_FABRICATE_SNAPSHOTS',
         })
      )
   } finally {
      await prisma.$disconnect()
   }
}

async function reconcileOne(
   address: {
      id: string
      city: string
      cityId: string | null
      provinceId: string | null
   },
   location: ReturnType<typeof resolveLocation>,
   apply: boolean
) {
   if (!location) {
      console.log(
         JSON.stringify({
            addressId: address.id,
            status: 'UNRESOLVED_OR_AMBIGUOUS',
         })
      )
      return { matched: false, updated: 0 }
   }
   if (address.cityId || address.provinceId)
      return { matched: true, updated: 0 }
   console.log(
      JSON.stringify({
         addressId: address.id,
         status: 'MATCH',
         cityId: location.cityId,
         provinceId: location.provinceId,
      })
   )
   if (!apply) return { matched: true, updated: 0 }
   const result = await prisma.address.updateMany({
      where: {
         id: address.id,
         city: address.city,
         cityId: null,
         provinceId: null,
      },
      data: {
         cityId: location.cityId,
         provinceId: location.provinceId,
         province: location.province,
      },
   })
   return { matched: true, updated: result.count }
}

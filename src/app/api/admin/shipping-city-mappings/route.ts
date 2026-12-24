import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { carrierMappingSchema } from '@/lib/carrier-city-mapping'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const CONTRACT_SHIPPING_METHODS = 'shipping-methods' as const
const READ_ACCESS = 'read' as const
const CONTRACT_POST = 'Post' as const
const CONTRACT_TIPAX = 'Tipax' as const
const CONTRACT_CHAPAR = 'Chapar' as const
const CARRIERCODE_HEADER = 'carrierCode' as const
const CODE_INVALID_CARRIER = 'INVALID_CARRIER' as const
const SORT_ASCENDING = 'asc' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_JSON = 'INVALID_JSON' as const
const CODE_INVALID_MAPPING = 'INVALID_MAPPING' as const
const CODE_CODE_ALREADY_ASSIGNED = 'CODE_ALREADY_ASSIGNED' as const
const APPLY_HEADER = 'apply' as const
const TRUE_ARIA_VALUE = 'true' as const
const CODE_MAPPING_IMPORT_CONFLICT = 'MAPPING_IMPORT_CONFLICT' as const

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_SHIPPING_METHODS, READ_ACCESS)))
      return forbidden()
   const parsed = z
      .enum([CONTRACT_POST, CONTRACT_TIPAX, CONTRACT_CHAPAR])
      .safeParse(new URL(req.url).searchParams.get(CARRIERCODE_HEADER))
   if (!parsed.success)
      return NextResponse.json(
         { message: CODE_INVALID_CARRIER },
         { status: 400 }
      )
   const mappings = await prisma.carrierCityMapping.findMany({
      where: { carrierCode: parsed.data },
      orderBy: { cityId: SORT_ASCENDING },
      select: { cityId: true, code: true, source: true },
   })
   return NextResponse.json(
      { version: 1, carrierCode: parsed.data, mappings },
      { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
   )
}
/** Additive/upsert import. Empty imports never erase operational mappings. Dry run is default. */
async function POSTImpl(req: Request) {
   if (!(await requirePermission(req, CONTRACT_SHIPPING_METHODS, WRITE_ACCESS)))
      return forbidden()
   let body: unknown
   try {
      body = await req.json()
   } catch {
      return NextResponse.json({ message: CODE_INVALID_JSON }, { status: 400 })
   }
   const parsed = carrierMappingSchema.safeParse(body)
   if (!parsed.success)
      return NextResponse.json(
         { message: CODE_INVALID_MAPPING, issues: parsed.error.issues },
         { status: 400 }
      )
   const input = parsed.data
   const existing = await prisma.carrierCityMapping.findMany({
      where: { carrierCode: input.carrierCode },
   })
   const conflicts = input.mappings.filter((row) =>
      existing.some((old) => old.code === row.code && old.cityId !== row.cityId)
   )
   if (conflicts.length > 0)
      return NextResponse.json(
         { message: CODE_CODE_ALREADY_ASSIGNED, conflicts },
         { status: 409 }
      )
   const apply =
      new URL(req.url).searchParams.get(APPLY_HEADER) === TRUE_ARIA_VALUE
   if (apply) {
      try {
         await prisma.$transaction(
            input.mappings.map((row) =>
               prisma.carrierCityMapping.upsert({
                  where: {
                     carrierCode_cityId: {
                        carrierCode: input.carrierCode,
                        cityId: row.cityId,
                     },
                  },
                  create: { ...row, carrierCode: input.carrierCode },
                  update: { code: row.code, source: row.source },
               })
            )
         )
      } catch {
         return NextResponse.json(
            { message: CODE_MAPPING_IMPORT_CONFLICT },
            { status: 409 }
         )
      }
   }
   return NextResponse.json({ dryRun: !apply, count: input.mappings.length })
}

export const POST = withBrowserMutationReceipt(POSTImpl)

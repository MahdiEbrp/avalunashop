import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { carrierMappingSchema } from '@/lib/carrier-city-mapping'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export async function GET(req: Request) {
   if (!(await requirePermission(req, 'shipping-methods', 'read')))
      return forbidden()
   const parsed = z
      .enum(['Post', 'Tipax', 'Chapar'])
      .safeParse(new URL(req.url).searchParams.get('carrierCode'))
   if (!parsed.success)
      return NextResponse.json({ message: 'INVALID_CARRIER' }, { status: 400 })
   const mappings = await prisma.carrierCityMapping.findMany({
      where: { carrierCode: parsed.data },
      orderBy: { cityId: 'asc' },
      select: { cityId: true, code: true, source: true },
   })
   return NextResponse.json(
      { version: 1, carrierCode: parsed.data, mappings },
      { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
   )
}
/** Additive/upsert import. Empty imports never erase operational mappings. Dry run is default. */
export async function POST(req: Request) {
   if (!(await requirePermission(req, 'shipping-methods', 'write')))
      return forbidden()
   let body: unknown
   try {
      body = await req.json()
   } catch {
      return NextResponse.json({ message: 'INVALID_JSON' }, { status: 400 })
   }
   const parsed = carrierMappingSchema.safeParse(body)
   if (!parsed.success)
      return NextResponse.json(
         { message: 'INVALID_MAPPING', issues: parsed.error.issues },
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
         { message: 'CODE_ALREADY_ASSIGNED', conflicts },
         { status: 409 }
      )
   const apply = new URL(req.url).searchParams.get('apply') === 'true'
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
            { message: 'MAPPING_IMPORT_CONFLICT' },
            { status: 409 }
         )
      }
   }
   return NextResponse.json({ dryRun: !apply, count: input.mappings.length })
}

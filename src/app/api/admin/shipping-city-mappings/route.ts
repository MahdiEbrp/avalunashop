import { auditActorRole, recordAudit } from '@/lib/audit'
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
const AUDIT_ACTION_CITY_MAPPING_UPDATE = 'SHIPPING_CITY_MAPPING_UPDATE' as const
const AUDIT_ENTITY_CITY_MAPPING = 'ShippingCityMapping' as const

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
   const actor = await requirePermission(
      req,
      CONTRACT_SHIPPING_METHODS,
      WRITE_ACCESS
   )
   if (!actor) return forbidden()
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
      /* One summarizing audit row for the whole import, judged against the
         rows as read above: an import that re-states every mapping exactly
         as stored is a no-op and writes nothing. The upserts move into an
         interactive transaction so the audit row commits with them — a
         mapping change without its record is the hole the trail exists to
         prevent. */
      const existingByCityId = new Map(existing.map((row) => [row.cityId, row]))
      const changed = input.mappings.filter((row) => {
         const old = existingByCityId.get(row.cityId)
         return old?.code !== row.code || old?.source !== row.source
      })
      try {
         await prisma.$transaction(async (tx) => {
            for (const row of input.mappings) {
               await tx.carrierCityMapping.upsert({
                  where: {
                     carrierCode_cityId: {
                        carrierCode: input.carrierCode,
                        cityId: row.cityId,
                     },
                  },
                  create: { ...row, carrierCode: input.carrierCode },
                  update: { code: row.code, source: row.source },
               })
            }
            if (changed.length > 0) {
               await recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: auditActorRole(actor.roles),
                  action: AUDIT_ACTION_CITY_MAPPING_UPDATE,
                  entityType: AUDIT_ENTITY_CITY_MAPPING,
                  entityId: input.carrierCode,
                  metadata: {
                     carrierCode: input.carrierCode,
                     count: input.mappings.length,
                     changedCount: changed.length,
                     createdCount: changed.filter(
                        (row) => !existingByCityId.has(row.cityId)
                     ).length,
                     updatedCount: changed.filter((row) =>
                        existingByCityId.has(row.cityId)
                     ).length,
                  },
               })
            }
         })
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

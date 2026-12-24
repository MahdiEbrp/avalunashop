import type { Prisma } from '@/generated/prisma/client'
import {
   CONFLICT_SYNC_CODES,
   CatalogSyncError,
} from '@/lib/product-catalog-sync'
import { NextResponse } from 'next/server'

const HTTP_STATUS_409 = 409
const HTTP_STATUS_400 = 400
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_SKU_ALREADY_EXISTS = 'SKU_ALREADY_EXISTS' as const

export const productCatalogInclude = {
   categories: true,
   brand: true,
   options: {
      orderBy: { sortOrder: 'asc' as const },
      include: { values: { orderBy: { sortOrder: 'asc' as const } } },
   },
   variants: {
      orderBy: { sortOrder: 'asc' as const },
      include: {
         optionValues: {
            include: { optionValue: { include: { option: true } } },
         },
      },
   },
   attributeValues: {
      include: {
         definition: true,
         option: true,
      },
   },
} satisfies Prisma.ProductInclude

export function catalogSyncErrorResponse(error: CatalogSyncError) {
   return NextResponse.json(
      { message: error.code },
      {
         status: CONFLICT_SYNC_CODES.includes(error.code)
            ? HTTP_STATUS_409
            : HTTP_STATUS_400,
      }
   )
}

/**
 * A unique-constraint violation, recognisable without importing Prisma's error
 * class (which the edge runtime does not always carry).
 *
 * `P2002` on a variant write is almost always the SKU, which is the one unique
 * column the admin types by hand. The database is the only authority on whether
 * a SKU is free — a pre-flight `SELECT` cannot see a concurrent request — so
 * the conflict is detected here, at the write that lost the race, and answered
 * as a 409 rather than a 500.
 */
export function isUniqueConstraintViolation(error: unknown): boolean {
   return (
      typeof error === 'object' &&
      error !== null &&
      CONTRACT_CODE in error &&
      (error as { code?: unknown }).code === CONTRACT_P2002
   )
}

/** 409 for a SKU that is already taken, wherever the collision surfaces. */
export function skuConflictResponse() {
   return NextResponse.json(
      { message: CODE_SKU_ALREADY_EXISTS },
      { status: 409 }
   )
}

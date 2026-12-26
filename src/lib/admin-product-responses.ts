import type { Prisma } from '@/generated/prisma/client'
import {
   CONFLICT_SYNC_CODES,
   CatalogSyncError,
} from '@/lib/product-catalog-sync'
import { INVALID_PRODUCT_SLUG, PRODUCT_SLUG_TAKEN } from '@/lib/product-seo'
import { NextResponse } from 'next/server'

const HTTP_STATUS_409 = 409
const HTTP_STATUS_400 = 400
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_SKU_ALREADY_EXISTS = 'SKU_ALREADY_EXISTS' as const
const SLUG_FIELD = 'slug' as const
const SLUG_INDEX = 'Product_slug_key' as const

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

/**
 * Whether a P2002 came from the slug index rather than a variant SKU.
 * Prisma reports the target as field names (`['slug']`) or, depending on the
 * driver path, the constraint name (`Product_slug_key`); accept both. The
 * pre-flight lookup in `resolveProductSlugForWrite` catches the ordinary
 * clash, so this is the concurrent-save race — it must still answer as the
 * slug conflict, not as a SKU the admin never typed.
 */
export function isSlugUniqueViolation(error: unknown): boolean {
   if (!isUniqueConstraintViolation(error)) return false
   const target = (error as { meta?: { target?: unknown } }).meta?.target
   if (typeof target === 'string') {
      return target.includes(SLUG_FIELD) || target.includes(SLUG_INDEX)
   }
   return (
      Array.isArray(target) &&
      target.some((field) => field === SLUG_FIELD || field === SLUG_INDEX)
   )
}

/** 409 for a slug another product already owns; the form names it in Persian. */
export function slugConflictResponse() {
   return NextResponse.json(
      { message: PRODUCT_SLUG_TAKEN },
      { status: HTTP_STATUS_409 }
   )
}

/** 400 for a hand-typed slug that is not a valid URL segment. */
export function invalidProductSlugResponse() {
   return NextResponse.json(
      { message: INVALID_PRODUCT_SLUG },
      { status: HTTP_STATUS_400 }
   )
}

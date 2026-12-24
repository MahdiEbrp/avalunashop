import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MAX_SORT_ORDER_100000 = 100_000
const MAX_REORDERED_CATEGORIES = 500
const CODE_DUPLICATE_CATEGORY = 'DUPLICATE_CATEGORY' as const
const CODE_CATEGORY_NOT_FOUND = 'CATEGORY_NOT_FOUND' as const
const CODE_PARENT_NOT_FOUND = 'PARENT_NOT_FOUND' as const
const CONTRACT_CATEGORIES = 'categories' as const
const WRITE_ACCESS = 'write' as const
const CODE_CATEGORY_CYCLE = 'CATEGORY_CYCLE' as const
const CODE_INVALID_REORDER = 'INVALID_REORDER' as const
const CODE_ADMIN_CATEGORIES_REORDER = '[ADMIN_CATEGORIES_REORDER]' as const
const CODE_CATEGORY_REORDER_FAILED = 'CATEGORY_REORDER_FAILED' as const

const reorderSchema = z.object({
   /** Every category touched by the drag/reorder operation. */
   items: z
      .array(
         z.object({
            id: z.string().min(1),
            parentId: z.string().min(1).nullable(),
            sortOrder: z.number().int().min(0).max(MAX_SORT_ORDER_100000),
         })
      )
      .min(1)
      .max(MAX_REORDERED_CATEGORIES),
})

interface ExistingRow {
   id: string
   parentId: string | null
}

function validateBatch(
   items: { id: string; parentId: string | null }[],
   existing: ExistingRow[]
) {
   const ids = items.map((item) => item.id)
   if (new Set(ids).size !== ids.length) {
      return NextResponse.json(
         { message: CODE_DUPLICATE_CATEGORY },
         { status: 400 }
      )
   }

   const byId = new Map(existing.map((row) => [row.id, row]))
   for (const id of ids) {
      if (!byId.has(id)) {
         return NextResponse.json(
            { message: CODE_CATEGORY_NOT_FOUND },
            { status: 404 }
         )
      }
   }
   for (const item of items) {
      if (item.parentId && !byId.has(item.parentId)) {
         return NextResponse.json(
            { message: CODE_PARENT_NOT_FOUND },
            { status: 400 }
         )
      }
   }
   return null
}

/** Cycle check on the post-batch parent graph. */
function findCycle(
   items: { id: string; parentId: string | null }[],
   existing: ExistingRow[]
) {
   const nextParent = new Map(
      existing.map((row) => [row.id, row.parentId ?? null])
   )
   for (const item of items) nextParent.set(item.id, item.parentId)
   for (const item of items) {
      const seen = new Set<string>()
      let current = nextParent.get(item.id) ?? null
      while (current) {
         if (seen.has(current) || current === item.id) return true
         seen.add(current)
         current = nextParent.get(current) ?? null
      }
   }
   return false
}

/**
 * Persists a batch of reparent/reorder operations in ONE transaction and
 * rejects any move that would make a category its own ancestor.
 */
async function PATCHImpl(req: Request) {
   if (!(await requirePermission(req, CONTRACT_CATEGORIES, WRITE_ACCESS)))
      return forbidden()

   try {
      const { items } = reorderSchema.parse(await req.json())

      const existing = await prisma.category.findMany({
         select: { id: true, parentId: true },
      })
      const validationError = validateBatch(items, existing)
      if (validationError) return validationError
      if (findCycle(items, existing)) {
         return NextResponse.json(
            { message: CODE_CATEGORY_CYCLE },
            { status: 400 }
         )
      }

      await prisma.$transaction(
         items.map((item) =>
            prisma.category.update({
               where: { id: item.id },
               data: { parentId: item.parentId, sortOrder: item.sortOrder },
            })
         )
      )

      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ updated: items.length })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_REORDER },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_CATEGORIES_REORDER, error)
      return NextResponse.json(
         { message: CODE_CATEGORY_REORDER_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)

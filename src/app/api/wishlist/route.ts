import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'

const UNAUTHORIZED = 'Unauthorized' as const
const INVALID_PRODUCT_ID_2 = 'INVALID_PRODUCT_ID' as const
const PRODUCT_ID = 'productId' as const
const LIMIT_64 = 64
const X_USER_ID = 'X-USER-ID' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const NOT_FOUND = 'Not found' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const WISHLIST_GET_2 = '[WISHLIST_GET]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const PRODUCT_NOT_FOUND = 'Product not found' as const
const WISHLIST_POST_2 = '[WISHLIST_POST]' as const
const WISHLIST_DELETE_2 = '[WISHLIST_DELETE]' as const

const wishlistSelect = {
   id: true,
   title: true,
   slug: true,
   description: true,
   images: true,
   price: true,
   discount: true,
   stock: true,
   isAvailable: true,
   isFastDelivery: true,
   /* Variant subset so the card can show the effective «از» price, the real
      (summed) stock and the size/colour chips instead of the legacy
      product-level columns. Same shape as `VARIANT_CARD_INCLUDE`. */
   variants: {
      select: {
         price: true,
         discount: true,
         stock: true,
         isAvailable: true,
         optionValues: {
            select: {
               optionValue: {
                  select: {
                     value: true,
                     colorCode: true,
                     sortOrder: true,
                     option: { select: { title: true, sortOrder: true } },
                  },
               },
            },
         },
      },
   },
   brand: { select: { id: true, title: true, logo: true } },
   categories: { select: { id: true, title: true, description: true } },
} as const

function unauthorized() {
   return new NextResponse(UNAUTHORIZED, { status: 401 })
}

function invalidProductId() {
   return NextResponse.json({ message: INVALID_PRODUCT_ID_2 }, { status: 400 })
}

async function readProductId(req: Request): Promise<string | null> {
   try {
      const body: unknown = await req.json()
      if (
         typeof body !== 'object' ||
         body === null ||
         !(PRODUCT_ID in body) ||
         typeof body.productId !== 'string' ||
         body.productId.length === 0 ||
         body.productId.length > LIMIT_64
      )
         return null
      return body.productId
   } catch {
      return null
   }
}

export async function GET(req: Request) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) return unauthorized()

   try {
      const user = await prisma.user.findUnique({
         where: { id: userId },
         /* Wishlisted products that went back to DRAFT/ARCHIVED disappear
            from the list rather than linking to a 404 PDP. */
         select: {
            wishlist: {
               where: { status: PUBLISHED_2 },
               select: wishlistSelect,
            },
         },
      })

      if (!user) return new NextResponse(NOT_FOUND, { status: 404 })

      return NextResponse.json(user.wishlist, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(WISHLIST_GET_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

async function POSTImpl(req: Request) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) return unauthorized()

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const productId = await readProductId(req)
      if (!productId) return invalidProductId()

      /* Only published products can be wishlisted; an unpublished id 404s
         exactly like an unknown one (no existence leak). */
      const product = await prisma.product.findFirst({
         where: { id: productId, status: PUBLISHED_2 },
         select: { id: true },
      })
      if (!product) return new NextResponse(PRODUCT_NOT_FOUND, { status: 404 })

      const user = await prisma.user.update({
         where: { id: userId },
         data: { wishlist: { connect: { id: productId } } },
         select: { wishlist: { select: wishlistSelect } },
      })

      return NextResponse.json(user.wishlist, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(WISHLIST_POST_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

async function DELETEImpl(req: Request) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) return unauthorized()

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const productId = await readProductId(req)
      if (!productId) return invalidProductId()

      /* Only published products can be wishlisted; an unpublished id 404s
         exactly like an unknown one (no existence leak). */
      const product = await prisma.product.findFirst({
         where: { id: productId, status: PUBLISHED_2 },
         select: { id: true },
      })
      if (!product) return new NextResponse(PRODUCT_NOT_FOUND, { status: 404 })

      const user = await prisma.user.update({
         where: { id: userId },
         data: { wishlist: { disconnect: { id: productId } } },
         select: { wishlist: { select: wishlistSelect } },
      })

      return NextResponse.json(user.wishlist, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(WISHLIST_DELETE_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)

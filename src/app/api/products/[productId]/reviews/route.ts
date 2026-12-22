import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_5 = 5
const TRIPLE_COUNT = 3
const MILLISECONDS_PER_SECOND = 1000
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const PRODUCT_ID_REQUIRED_2 = 'PRODUCT_ID_REQUIRED' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const PRODUCT_NOT_FOUND_2 = 'PRODUCT_NOT_FOUND' as const
const SORT_DESCENDING = 'desc' as const
const PERCENT_SCALE = 100
const PRODUCT_REVIEWS_GET_2 = '[PRODUCT_REVIEWS_GET]' as const
const INTERNAL_ERROR_2 = 'INTERNAL_ERROR' as const
const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED_2 = 'UNAUTHORIZED' as const
const PROCESSING = 'Processing' as const
const SHIPPED = 'Shipped' as const
const DELIVERED = 'Delivered' as const
const VERIFIED_PURCHASE_REQUIRED_2 = 'VERIFIED_PURCHASE_REQUIRED' as const
const REVIEW_ALREADY_EXISTS_2 = 'REVIEW_ALREADY_EXISTS' as const
const INVALID_REVIEW_2 = 'INVALID_REVIEW' as const
const PRODUCT_REVIEWS_POST_2 = '[PRODUCT_REVIEWS_POST]' as const
const REVIEW_NOT_FOUND_2 = 'REVIEW_NOT_FOUND' as const
const PRODUCT_REVIEWS_DELETE_2 = '[PRODUCT_REVIEWS_DELETE]' as const

const reviewSchema = z.object({
   rating: z.number().int().min(1).max(LIMIT_5),
   text: z.string().trim().min(TRIPLE_COUNT).max(MILLISECONDS_PER_SECOND),
})

type RouteContext = Readonly<{ params: Promise<{ productId: string }> }>

function isUniqueConstraintError(error: unknown): boolean {
   return (
      typeof error === 'object' &&
      error !== null &&
      CODE in error &&
      error.code === P2002_2
   )
}

export async function GET(_req: Request, { params }: RouteContext) {
   const { productId } = await params
   if (!productId) {
      return NextResponse.json(
         { message: PRODUCT_ID_REQUIRED_2 },
         { status: 400 }
      )
   }

   try {
      const product = await prisma.product.findFirst({
         where: { id: productId, status: PUBLISHED_2 },
         select: { id: true },
      })
      if (!product) {
         return NextResponse.json(
            { message: PRODUCT_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const reviews = await prisma.productReview.findMany({
         where: { productId },
         orderBy: { createdAt: SORT_DESCENDING },
         select: {
            id: true,
            rating: true,
            text: true,
            createdAt: true,
            user: {
               select: {
                  name: true,
               },
            },
         },
      })

      const count = reviews.length
      const averageRating =
         count === 0
            ? 0
            : Math.round(
                 ((reviews as { rating: number }[]).reduce(
                    (sum, item) => sum + item.rating,
                    0
                 ) /
                    count) *
                    PERCENT_SCALE
              ) / PERCENT_SCALE

      return NextResponse.json({
         reviews,
         summary: { count, averageRating },
      })
   } catch (error) {
      console.error(PRODUCT_REVIEWS_GET_2, error)
      return NextResponse.json({ message: INTERNAL_ERROR_2 }, { status: 500 })
   }
}

async function POSTImpl(req: Request, { params }: RouteContext) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) {
      return NextResponse.json({ message: UNAUTHORIZED_2 }, { status: 401 })
   }

   const { productId } = await params
   if (!productId) {
      return NextResponse.json(
         { message: PRODUCT_ID_REQUIRED_2 },
         { status: 400 }
      )
   }

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const data = reviewSchema.parse(await req.json())

      const product = await prisma.product.findUnique({
         where: { id: productId },
         select: { id: true },
      })
      if (!product) {
         return NextResponse.json(
            { message: PRODUCT_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      const verifiedPurchase = await prisma.order.findFirst({
         where: {
            userId,
            isPaid: true,
            status: { in: [PROCESSING, SHIPPED, DELIVERED] },
            orderItems: {
               some: { productId },
            },
         },
         select: { id: true },
      })
      if (!verifiedPurchase) {
         return NextResponse.json(
            { message: VERIFIED_PURCHASE_REQUIRED_2 },
            { status: 403 }
         )
      }

      const existing = await prisma.productReview.findUnique({
         where: {
            UniqueProductProductReview: {
               productId,
               userId,
            },
         },
         select: { id: true },
      })
      if (existing) {
         return NextResponse.json(
            { message: REVIEW_ALREADY_EXISTS_2 },
            { status: 409 }
         )
      }

      const review = await prisma.productReview.create({
         data: {
            productId,
            userId,
            rating: data.rating,
            text: data.text,
         },
         select: {
            id: true,
            productId: true,
            rating: true,
            text: true,
            createdAt: true,
         },
      })

      return NextResponse.json(review, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_REVIEW_2 },
            { status: 400 }
         )
      }
      if (isUniqueConstraintError(error)) {
         return NextResponse.json(
            { message: REVIEW_ALREADY_EXISTS_2 },
            { status: 409 }
         )
      }
      console.error(PRODUCT_REVIEWS_POST_2, error)
      return NextResponse.json({ message: INTERNAL_ERROR_2 }, { status: 500 })
   }
}

async function DELETEImpl(req: Request, { params }: RouteContext) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) {
      return NextResponse.json({ message: UNAUTHORIZED_2 }, { status: 401 })
   }

   const { productId } = await params
   if (!productId) {
      return NextResponse.json(
         { message: PRODUCT_ID_REQUIRED_2 },
         { status: 400 }
      )
   }

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const deleted = await prisma.productReview.deleteMany({
         where: { productId, userId },
      })
      if (deleted.count === 0) {
         return NextResponse.json(
            { message: REVIEW_NOT_FOUND_2 },
            { status: 404 }
         )
      }

      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(PRODUCT_REVIEWS_DELETE_2, error)
      return NextResponse.json({ message: INTERNAL_ERROR_2 }, { status: 500 })
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)

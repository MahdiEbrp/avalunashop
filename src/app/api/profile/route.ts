import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { shapeCartForClient } from '@/lib/cart'
import prisma from '@/lib/prisma'
import {
   USER_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED = 'Unauthorized' as const
const FAIL = 'fail' as const
const PROFILE_UNAVAILABLE_2 = 'PROFILE_UNAVAILABLE' as const
const THE_ACCOUNT_IS_MISSING_OR_ITS_EMAIL_IS_UNVERIFIED =
   'The account is missing or its email is unverified.' as const
const ACCOUNT_BANNED_2 = 'ACCOUNT_BANNED' as const
const PROFILE_GET_2 = '[PROFILE_GET]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const PROFILE_PATCH_2 = 'profile-patch' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const INVALID_PROFILE_UPDATE_2 = 'INVALID_PROFILE_UPDATE' as const
const PROFILE_PATCH_3 = '[PROFILE_PATCH]' as const

const profilePatchSchema = z.object({
   name: z.string().trim().min(1).max(LIMIT_120),
})

export async function GET(req: Request) {
   try {
      const userId = req.headers.get(X_USER_ID)

      if (!userId) {
         return new NextResponse(UNAUTHORIZED, { status: 401 })
      }

      const user = await prisma.user.findUnique({
         where: { id: userId },
         /* Only whether a customer password exists is reported; the hash
            itself never leaves this handler. It is omitted globally, so
            this read opts back in explicitly. */
         omit: { customerPasswordHash: false },
         include: {
            cart: {
               include: {
                  items: {
                     include: {
                        product: true,
                        /* Variant snapshot so cart consumers (state/Cart,
                           mini cart, cart page) can key lines by
                           product+variant without a second round trip. */
                        variant: {
                           include: {
                              optionValues: {
                                 include: {
                                    optionValue: { select: { value: true } },
                                 },
                              },
                           },
                        },
                     },
                  },
               },
            },
            addresses: true,
            wishlist: true,
         },
      })

      if (!user) {
         return NextResponse.json(
            {
               status: FAIL,
               message: PROFILE_UNAVAILABLE_2,
               detail: THE_ACCOUNT_IS_MISSING_OR_ITS_EMAIL_IS_UNVERIFIED,
            },
            { status: 403 }
         )
      }

      if (user.isBanned) {
         return NextResponse.json(
            { status: FAIL, message: ACCOUNT_BANNED_2 },
            {
               status: 403,
               headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
            }
         )
      }

      /* A proven credential, any door: a verified email or phone (OTP), or
         a customer password set for the username door. An unverified OTP
         placeholder row has none of these and stays out. */
      const hasProvenCredential =
         user?.isEmailVerified === true ||
         user?.isPhoneVerified === true ||
         Boolean(user?.customerPasswordHash)
      if (!hasProvenCredential) {
         return NextResponse.json(
            {
               status: FAIL,
               message: PROFILE_UNAVAILABLE_2,
               detail: THE_ACCOUNT_IS_MISSING_OR_ITS_EMAIL_IS_UNVERIFIED,
            },
            { status: 403 }
         )
      }

      return NextResponse.json({
         phone: user.phone,
         email: user.email,
         name: user.name,
         username: user.username,
         hasCustomerPassword: Boolean(user.customerPasswordHash),
         birthday: user.birthday,
         addresses: user.addresses,
         wishlist: user.wishlist,
         /* Same flat variant snapshot the /api/cart responses ship. */
         cart: shapeCartForClient(user.cart),
      })
   } catch (error) {
      console.error(PROFILE_GET_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

async function PATCHImpl(req: Request) {
   const userId = req.headers.get(X_USER_ID)
   if (!userId) {
      return new NextResponse(UNAUTHORIZED, { status: 401 })
   }

   const verdict = await consume(
      limitKey(PROFILE_PATCH_2, clientIp(req), userId),
      USER_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const { name } = profilePatchSchema.parse(await req.json())
      const updated = await prisma.user.update({
         where: { id: userId },
         data: { name },
         select: { name: true, email: true, phone: true },
      })

      return NextResponse.json(updated, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_PROFILE_UPDATE_2 },
            { status: 400 }
         )
      }
      console.error(PROFILE_PATCH_3, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)

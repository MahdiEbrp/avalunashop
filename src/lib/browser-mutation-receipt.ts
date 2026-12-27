import prisma from '@/lib/prisma'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'

const PAGE_OPERATION_HEADER = 'X-Page-Operation' as const
const REQUEST_HASH_HEADER = 'X-Request-Hash' as const
const X_USER_ID = 'X-USER-ID' as const
const FETCH_SITE_HEADER = 'sec-fetch-site' as const
const SAME_ORIGIN = 'same-origin' as const
const SHA256 = 'sha256' as const
const HEX = 'hex' as const
const P2002 = 'P2002' as const
const ERROR_CODE_PROPERTY = 'code' as const
const PENDING = 'PENDING' as const
const SUCCEEDED = 'SUCCEEDED' as const
const REQUEST_ALREADY_SENT = 'REQUEST_ALREADY_SENT' as const
const REQUEST_IN_PROGRESS = 'REQUEST_IN_PROGRESS' as const
const MUTATION_RECEIPT_UNAVAILABLE = 'MUTATION_RECEIPT_UNAVAILABLE' as const
const SUCCESS_MIN_STATUS = 200
const REDIRECT_MAX_STATUS = 400
const ACCEPTED_STATUS = 202
const HTTP_CONFLICT_STATUS = 409
const HTTP_TOO_EARLY_STATUS = 425
const HTTP_SERVICE_UNAVAILABLE_STATUS = 503
const FA_LOCALE = 'fa' as const
const MUTATION_MESSAGES = 'browserMutation' as const
const DUPLICATE = 'duplicate' as const
const IN_PROGRESS = 'inProgress' as const
const UNAVAILABLE = 'unavailable' as const
const ORDER_ROUTE = '/api/orders' as const
const PAYMENT_ROUTE = '/api/payments/tabapay' as const
const mutationT = createTranslator({
   locale: FA_LOCALE,
   messages,
   namespace: MUTATION_MESSAGES,
})

function unavailableResponse() {
   return NextResponse.json(
      { code: MUTATION_RECEIPT_UNAVAILABLE, message: mutationT(UNAVAILABLE) },
      { status: HTTP_SERVICE_UNAVAILABLE_STATUS }
   )
}

function isUniqueReceipt(error: unknown) {
   return (
      typeof error === 'object' &&
      error !== null &&
      ERROR_CODE_PROPERTY in error &&
      error.code === P2002
   )
}

async function resumeResult(pathname: string, response: Response) {
   if (pathname !== ORDER_ROUTE && pathname !== PAYMENT_ROUTE) return null
   try {
      const data: unknown = await response.clone().json()
      if (!data || typeof data !== 'object') return null
      const payload = data as {
         id?: unknown
         number?: unknown
         paymentMethodName?: unknown
         paymentUrl?: unknown
      }
      if (pathname === ORDER_ROUTE && typeof payload.id === 'string')
         /* paymentMethodName/number ride along so a duplicate پرداخت در محل
            submission can show its confirmation instead of being sent to a
            gateway that will refuse the already-confirmed order. */
         return {
            orderId: payload.id,
            ...(typeof payload.number === 'number'
               ? { orderNumber: payload.number }
               : {}),
            ...(typeof payload.paymentMethodName === 'string'
               ? { paymentMethodName: payload.paymentMethodName }
               : {}),
         }
      if (pathname === PAYMENT_ROUTE && typeof payload.paymentUrl === 'string')
         return { paymentUrl: payload.paymentUrl }
   } catch {
      // Never store an unparseable or arbitrary API response.
   }
   return null
}

async function existingReceiptResponse(id: string) {
   try {
      const receipt = await prisma.browserMutationReceipt.findUnique({
         where: { id },
         select: { status: true, result: true },
      })
      const succeeded = receipt?.status === SUCCEEDED
      return NextResponse.json(
         {
            code: succeeded ? REQUEST_ALREADY_SENT : REQUEST_IN_PROGRESS,
            message: mutationT(succeeded ? DUPLICATE : IN_PROGRESS),
            result: receipt?.result ?? undefined,
         },
         { status: succeeded ? HTTP_CONFLICT_STATUS : HTTP_TOO_EARLY_STATUS }
      )
   } catch {
      return unavailableResponse()
   }
}

/**
 * Wraps browser mutations after proxy has checked the body fingerprint. Direct
 * server-to-server callers (no browser headers) keep their own route contract:
 * payment callbacks and cron jobs have independent retry semantics.
 *
 * A committed receipt is never removed on a subsequent request. An in-flight
 * receipt blocks a race; if a process dies after a side effect but before the
 * receipt is committed, it deliberately remains pending (fail closed), rather
 * than risking a duplicate effect. That ambiguous state needs operator review.
 */
export function withBrowserMutationReceipt<
   Req extends Request,
   Args extends unknown[],
   Result extends Response,
>(
   handler: (req: Req, ...args: Args) => Promise<Result>
): (req: Req, ...args: Args) => Promise<Result | NextResponse> {
   return async (req, ...args) => {
      const pageId = req.headers.get(PAGE_OPERATION_HEADER)
      const requestHash = req.headers.get(REQUEST_HASH_HEADER)
      if (
         !pageId ||
         !requestHash ||
         req.headers.get(FETCH_SITE_HEADER) !== SAME_ORIGIN
      )
         return handler(req, ...args)

      const identity = req.headers.get(X_USER_ID) ?? ''
      const id = createHash(SHA256)
         .update(JSON.stringify([identity, pageId, requestHash]))
         .digest(HEX)
      try {
         await prisma.browserMutationReceipt.create({
            data: { id, status: PENDING },
         })
      } catch (error) {
         return isUniqueReceipt(error)
            ? existingReceiptResponse(id)
            : unavailableResponse()
      }

      let response: Result
      try {
         response = await handler(req, ...args)
      } catch (error) {
         await prisma.browserMutationReceipt.deleteMany({ where: { id } })
         throw error
      }
      // 202 denotes accepted but not completed: it must remain retryable.
      if (
         response.status < SUCCESS_MIN_STATUS ||
         response.status >= REDIRECT_MAX_STATUS ||
         response.status === ACCEPTED_STATUS
      ) {
         await prisma.browserMutationReceipt.deleteMany({ where: { id } })
         return response
      }
      try {
         const result = await resumeResult(new URL(req.url).pathname, response)
         await prisma.browserMutationReceipt.update({
            where: { id },
            data: { status: SUCCEEDED, ...(result ? { result } : {}) },
         })
         return response
      } catch {
         // Keep PENDING so a potentially successful side effect is not retried.
         return unavailableResponse()
      }
   }
}

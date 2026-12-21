import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { type ClassValue, clsx } from 'clsx'
import { createTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { twMerge } from 'tailwind-merge'
import { ZodError, z } from 'zod'

const HTTP_INTERNAL_ERROR_STATUS = 500
const REQUEST_ERROR = 'request_error' as const
const ERROR = 'error' as const
const ROUTE = 'route' as const
const GET_ERROR_RESPONSE = 'getErrorResponse' as const
const APP_ROUTER = 'App Router' as const
const UNKNOWN_2 = 'UNKNOWN' as const
const UNKNOWN_3 = 'unknown' as const
const HANDLED_ERROR = 'HandledError' as const
const FAIL = 'fail' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const COMPACT = 'compact' as const
const PERSIAN_LOCALE = 'fa' as const
const COMMON = 'common' as const
const TOMAN = 'toman' as const

export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs))
}

/* Re-exported so callers keep one import for URL helpers. The canonical
   resolution (and its fallback) lives in `src/lib/site-url.ts`. */
export { absoluteUrl } from '@/lib/site-url'

/**
 * Narrows away `null` and `undefined`.
 *
 * Declared as a type predicate on purpose: callers use it as a guard
 * (`isVariableValid(cart.items) && cart.items.map(...)`), which only removes the
 * error under `strictNullChecks` if TypeScript can see the narrowing. Without
 * the predicate every guard still compiled as "maybe null" and each call site
 * needed its own assertion.
 */
export function isVariableValid<T>(
   variable: T | null | undefined
): variable is T {
   return variable !== null && variable !== undefined
}

/**
 * A JSON error response, and a log line only when the status says something
 * went wrong on our side.
 *
 * This used to call `console.error` unconditionally, which meant the most
 * ordinary things a shop does — a visitor whose access token expired (401), a
 * page that is not there (404), a form that failed validation (400) — were
 * written to the error stream. 82 of the 112 call sites pass a 4xx. On a real
 * traffic mix those lines outnumber genuine failures by orders of magnitude, and
 * an alert on the error stream becomes an alert nobody reads. The errors that
 * matter are exactly the ones that get lost in it.
 *
 * So: a 5xx is logged as one structured line (see `lib/observability/errors`),
 * and a 4xx is a normal answer to the client and nothing more.
 */
export function getErrorResponse(
   status = HTTP_INTERNAL_ERROR_STATUS,
   message: string,
   errors: ZodError | null = null
) {
   if (status >= HTTP_INTERNAL_ERROR_STATUS) {
      console.error(
         JSON.stringify({
            event: REQUEST_ERROR,
            severity: ERROR,
            kind: ROUTE,
            routePath: GET_ERROR_RESPONSE,
            routerKind: APP_ROUTER,
            method: UNKNOWN_2,
            path: UNKNOWN_3,
            digest: null,
            errorName: HANDLED_ERROR,
            errorCode: message,
            status,
            at: new Date().toISOString(),
            /* Kept separate from `errorCode`: field names help, values may not. */
            fieldErrors: errors
               ? Object.keys(z.flattenError(errors).fieldErrors)
               : [],
         })
      )
   }

   return new NextResponse(
      JSON.stringify({
         status: status < HTTP_INTERNAL_ERROR_STATUS ? FAIL : ERROR,
         message,
         errors: errors ? z.flattenError(errors) : null,
      }),
      {
         status,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
      }
   )
}

const persianNumberFormatter = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   maximumFractionDigits: 0,
})

/**
 * Chart axes: «۲٫۵ میلیون», «۲۵۰ هزار».
 *
 * `Intl`'s own compact notation, so the units are Persian and correct
 * without a single hardcoded «م»/«ه» — and so a locale change moves them
 * too. One decimal: an axis that reads «۲٫۵ میلیون» is telling you more than
 * one that reads «۲ میلیون» and «۳ میلیون» for neighbouring gridlines.
 */
const compactNumberFormatter = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   notation: COMPACT,
   maximumFractionDigits: 1,
})

const commonT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

export const formatter = {
   /** Money: digits plus the «تومان» unit. Never use this for a count. */
   format: (value: number) =>
      commonT(TOMAN, {
         amount: persianNumberFormatter.format(Math.round(value)),
      }),

   /**
    * A plain Persian number — a stock count, a sales count, a row count.
    *
    * `format` appends the currency unit, so using it for a count printed
    * «۳۰ تومان» as a stock level and «۱۲ تومان» as a sales figure. Two
    * functions instead of one formatter with a flag: the unit is either part of
    * the value or it is not, and that is a property of the call site.
    */
   number: (value: number) => persianNumberFormatter.format(Math.round(value)),

   /** A chart axis tick: «۲٫۵ میلیون», «۲۵۰ هزار», «۹۵۰». */
   compact: (value: number) => compactNumberFormatter.format(value),
}

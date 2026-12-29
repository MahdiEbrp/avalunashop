import prisma from '@/lib/prisma'
import {
   SEARCH_SUGGEST_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { normalizeSearchInput, searchVariants } from '@/lib/search'
import { NextResponse } from 'next/server'

const VERCEL_ENABLED_ENV_VALUE = '1' as const
const X_VERCEL_FORWARDED_FOR = 'x-vercel-forwarded-for' as const
const TRUE = 'true' as const
const CF_CONNECTING_IP = 'cf-connecting-ip' as const
const SEARCH_SUGGEST = 'search-suggest' as const
const SUGGEST_RATE_LIMIT_LIMITER_UNAVAILABLE_SEARCH_IS_FAILING_O =
   '[SUGGEST_RATE_LIMIT] limiter unavailable; search is failing open' as const
const Q_CONST_RAW_SEARCH_PARAMS = 'q' as const
const LIMIT_80 = 80
const PAIR_COUNT = 2
const INSENSITIVE = 'insensitive' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const SORT_DESCENDING = 'desc' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const LIMIT_4 = 4
const SUGGEST_2 = '[SUGGEST]' as const

export const dynamic = 'force-dynamic'

const RESPONSE_HEADERS = { 'Cache-Control': RESPONSE_CACHE_NO_STORE }

/**
 * Search autocomplete for the header. Returns up to 8 available products
 * whose title/brand matches the query (same variant expansion as /products),
 * plus a cheap in-title suggestion list. GET /api/products/suggest?q=…
 */
export async function GET(req: Request) {
   // This public, read-only endpoint deliberately fails open if Redis is down.
   // Do not extend that policy to checkout, sessions or authenticated writes.
   try {
      // Trust edge-specific identity only when this deployment actually uses it.
      // Cloudflare origins must also block direct, non-Cloudflare ingress.
      const headers = new Headers(req.headers)
      if (process.env.VERCEL !== VERCEL_ENABLED_ENV_VALUE)
         headers.delete(X_VERCEL_FORWARDED_FOR)
      if (process.env.TRUST_CLOUDFLARE_PROXY !== TRUE)
         headers.delete(CF_CONNECTING_IP)
      const ip = clientIp(new Request(req.url, { headers }))
      const verdict = await consume(
         limitKey(SEARCH_SUGGEST, ip, ''),
         SEARCH_SUGGEST_POLICY
      )
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)
   } catch {
      console.error(SUGGEST_RATE_LIMIT_LIMITER_UNAVAILABLE_SEARCH_IS_FAILING_O)
   }

   const { searchParams } = new URL(req.url)
   const raw = searchParams.get(Q_CONST_RAW_SEARCH_PARAMS) ?? ''
   const query = normalizeSearchInput(raw).slice(0, LIMIT_80).trim()

   if (query.length < PAIR_COUNT) {
      return NextResponse.json(
         { products: [], suggestions: [] },
         { headers: RESPONSE_HEADERS }
      )
   }

   try {
      const variants = searchVariants(query)
      const or = variants.flatMap((variant) => [
         { title: { contains: variant, mode: INSENSITIVE } },
         {
            brand: {
               title: { contains: variant, mode: INSENSITIVE },
            },
         },
      ])

      const matched = await prisma.product.findMany({
         where: { status: PUBLISHED_2, isAvailable: true, OR: or },
         select: {
            id: true,
            title: true,
            images: true,
            brand: { select: { title: true } },
         },
         orderBy: [
            { isFeatured: SORT_DESCENDING },
            { createdAt: SORT_DESCENDING },
         ],
         take: 8,
      })

      /* No match is a dead end («مشاهده همه نتایج» led to an empty page):
         fall back to the newest products, flagged so the UI labels them
         as suggestions and hides the show-all row. */
      const isFallback = matched.length === 0
      const products = isFallback
         ? await prisma.product.findMany({
              where: { status: PUBLISHED_2, isAvailable: true },
              select: {
                 id: true,
                 title: true,
                 images: true,
                 brand: { select: { title: true } },
              },
              orderBy: [{ createdAt: SORT_DESCENDING }, { id: 'asc' }],
              take: 4,
           })
         : matched

      /* Distinct keyword-ish suggestions derived from the matched titles. */
      const suggestions = [
         ...new Set(
            products.flatMap((product) =>
               product.title
                  .split(/\s+/)
                  .map((word) => word.trim())
                  .filter(
                     (word) =>
                        word.length >= PAIR_COUNT &&
                        word
                           .toLocaleLowerCase(PERSIAN_REGION_LOCALE)
                           .includes(
                              query.toLocaleLowerCase(PERSIAN_REGION_LOCALE)
                           )
                  )
            )
         ),
      ].slice(0, LIMIT_4)

      return NextResponse.json(
         {
            products: products.map((product) => ({
               id: product.id,
               title: product.title,
               image: product.images[0] ?? null,
               brand: product.brand?.title ?? null,
            })),
            suggestions: isFallback ? [] : suggestions,
            isFallback,
         },
         {
            headers: RESPONSE_HEADERS,
         }
      )
   } catch (error) {
      console.error(SUGGEST_2, error)
      return NextResponse.json(
         { products: [], suggestions: [] },
         { headers: RESPONSE_HEADERS }
      )
   }
}

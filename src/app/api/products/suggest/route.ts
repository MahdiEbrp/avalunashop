import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import prisma from '@/lib/prisma'
import {
   SEARCH_SUGGEST_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { normalizeSearchInput, searchVariants } from '@/lib/search'
import { NextResponse } from 'next/server'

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
      if (process.env.VERCEL !== '1') headers.delete('x-vercel-forwarded-for')
      if (process.env.TRUST_CLOUDFLARE_PROXY !== 'true')
         headers.delete('cf-connecting-ip')
      const ip = clientIp(new Request(req.url, { headers }))
      const verdict = await consume(
         limitKey('search-suggest', ip, ''),
         SEARCH_SUGGEST_POLICY
      )
      if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)
   } catch {
      console.error(
         '[SUGGEST_RATE_LIMIT] limiter unavailable; search is failing open'
      )
   }

   const { searchParams } = new URL(req.url)
   const raw = searchParams.get('q') ?? ''
   const query = normalizeSearchInput(raw).slice(0, 80).trim()

   if (query.length < 2) {
      return NextResponse.json(
         { products: [], suggestions: [] },
         { headers: RESPONSE_HEADERS }
      )
   }

   try {
      const variants = searchVariants(query)
      const or = variants.flatMap((variant) => [
         { title: { contains: variant, mode: 'insensitive' as const } },
         {
            brand: {
               title: { contains: variant, mode: 'insensitive' as const },
            },
         },
      ])

      const products = await prisma.product.findMany({
         where: { status: 'PUBLISHED', isAvailable: true, OR: or },
         select: {
            id: true,
            title: true,
            images: true,
            brand: { select: { title: true } },
         },
         orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
         take: 8,
      })

      /* Distinct keyword-ish suggestions derived from the matched titles. */
      const suggestions = [
         ...new Set(
            products.flatMap((product) =>
               product.title
                  .split(/\s+/)
                  .map((word) => word.trim())
                  .filter(
                     (word) =>
                        word.length >= 2 &&
                        word
                           .toLocaleLowerCase('fa-IR')
                           .includes(query.toLocaleLowerCase('fa-IR'))
                  )
            )
         ),
      ].slice(0, 4)

      return NextResponse.json(
         {
            products: products.map((product) => ({
               id: product.id,
               title: product.title,
               image: product.images[0] ?? null,
               brand: product.brand?.title ?? null,
            })),
            suggestions,
         },
         {
            headers: RESPONSE_HEADERS,
         }
      )
   } catch (error) {
      console.error('[SUGGEST]', error)
      return NextResponse.json(
         { products: [], suggestions: [] },
         { headers: RESPONSE_HEADERS }
      )
   }
}

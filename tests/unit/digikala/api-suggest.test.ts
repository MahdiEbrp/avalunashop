import * as rateLimit from '@/lib/rate-limit'
import { GET } from '@/app/api/products/suggest/route'
import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () => import('../support/db').then((m) => m.prismaModule()))

describe('products suggest API', () => {
   it('returns an empty payload for short queries without hitting the database', async () => {
      const response = await GET(
         new Request('http://localhost/api/products/suggest?q=%20%20')
      )

      expect(await response.json()).toEqual({ products: [], suggestions: [] })
      expect(prismaMock.product.findMany).not.toHaveBeenCalled()
   })

   it('returns matched products and keyword-like suggestions', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         {
            id: 'p1',
            title: 'کیف چرم قهوه‌ای',
            images: ['/bag.png'],
            brand: { title: 'Acme' },
         },
         {
            id: 'p2',
            title: 'کیف دوشی مشکی',
            images: [],
            brand: null,
         },
      ])

      const response = await GET(
         new Request('http://localhost/api/products/suggest?q=' + encodeURIComponent('کیف'))
      )

      expect(response.headers.get('cache-control')).toBe('no-store')
      const body = await response.json()
      expect(body.products).toEqual([
         { id: 'p1', title: 'کیف چرم قهوه‌ای', image: '/bag.png', brand: 'Acme' },
         { id: 'p2', title: 'کیف دوشی مشکی', image: null, brand: null },
      ])
      expect(body.suggestions).toContain('کیف')
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 8 })
      )
   })

   it('falls back to newest products when nothing matches', async () => {
      prismaMock.product.findMany
         .mockResolvedValueOnce([])
         .mockResolvedValueOnce([
            {
               id: 'p9',
               title: 'جوراب تازه',
               images: ['/sock.png'],
               brand: { title: 'آوالونا' },
            },
         ])

      const response = await GET(
         new Request('http://localhost/api/products/suggest?q=Sho')
      )

      expect(await response.json()).toEqual({
         products: [
            { id: 'p9', title: 'جوراب تازه', image: '/sock.png', brand: 'آوالونا' },
         ],
         suggestions: [],
         isFallback: true,
      })
   })

   it('logs and returns an empty payload when the database fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
         /* the route logs and degrades gracefully */
      })
      prismaMock.product.findMany.mockRejectedValue(new Error('db down'))

      const response = await GET(
         new Request('http://localhost/api/products/suggest?q=shoe')
      )

      expect(await response.json()).toEqual({ products: [], suggestions: [] })
      expect(errorSpy).toHaveBeenCalled()
   })
})

describe('suggest route missing query', () => {
   it('returns an empty payload when the q parameter is absent', async () => {
      const response = await GET(new Request('http://localhost/api/products/suggest'))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ products: [], suggestions: [] })
      expect(prismaMock.product.findMany).not.toHaveBeenCalled()
   })
})


describe('public autocomplete rate limit', () => {
   it('permits 60 requests per IP and refuses the remaining 11 of a 71-request burst', async () => {
      prismaMock.product.findMany.mockResolvedValue([])
      const statuses: number[] = []
      for (let i = 0; i < 71; i += 1) {
         const response = await GET(new Request('https://shop.test/api/products/suggest?q=shoe', { headers: { 'x-forwarded-for': 'search-client' } }))
         statuses.push(response.status)
         if (i >= 60) {
            expect(response.headers.get('cache-control')).toBe('no-store')
            expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0)
         }
      }
      expect(statuses.filter((status) => status === 200)).toHaveLength(60)
      expect(statuses.filter((status) => status === 429)).toHaveLength(11)
      expect(prismaMock.product.findMany).toHaveBeenCalledTimes(120)
      const other = await GET(new Request('https://shop.test/api/products/suggest?q=shoe', { headers: { 'x-forwarded-for': 'another-client' } }))
      expect(other.status).toBe(200)
   })

   it('logs limiter failure without exposing the backend error and still serves search', async () => {
      vi.spyOn(rateLimit, 'consume').mockRejectedValue(new Error('private backend details'))
      const log = vi.spyOn(console, 'error').mockImplementation(() => { /* suppress expected diagnostic */ })
      prismaMock.product.findMany.mockResolvedValue([])
      const response = await GET(new Request('https://shop.test/api/products/suggest?q=shoe'))
      expect(response.status).toBe(200)
      expect(prismaMock.product.findMany).toHaveBeenCalled()
      expect(log).toHaveBeenCalledWith('[SUGGEST_RATE_LIMIT] limiter unavailable; search is failing open')
   })
})

it.each([
   { vercel: '1', cloudflare: 'false', expected: 'vercel-client' },
   { vercel: '0', cloudflare: 'true', expected: 'cloudflare-client' },
   { vercel: '0', cloudflare: 'false', expected: 'proxy-client' },
])('trusts only headers enabled for the deployment: $expected', async ({ vercel, cloudflare, expected }) => {
   vi.stubEnv('VERCEL', vercel)
   vi.stubEnv('TRUST_CLOUDFLARE_PROXY', cloudflare)
   const consume = vi.spyOn(rateLimit, 'consume').mockResolvedValue({ allowed: true, remaining: 59, retryAfterSeconds: 0 })
   const response = await GET(new Request('https://shop.test/api/products/suggest?q=a', {
      headers: {
         'x-vercel-forwarded-for': 'vercel-client',
         'cf-connecting-ip': 'cloudflare-client',
         'x-forwarded-for': 'proxy-client',
      },
   }))
   expect(response.status).toBe(200)
   expect(consume).toHaveBeenCalledWith(`rl:search-suggest:${expected}:`, rateLimit.SEARCH_SUGGEST_POLICY)
   expect(prismaMock.product.findMany).not.toHaveBeenCalled()
})


it.each(['', '?q=x', '?q=shoe'])('never caches autocomplete responses for %s', async (suffix) => {
   prismaMock.product.findMany.mockResolvedValue([])
   const response = await GET(new Request(`https://shop.test/api/products/suggest${suffix}`))
   expect(response.headers.get('cache-control')).toBe('no-store')
})

it('does not cache a degraded response when the database fails', async () => {
   vi.spyOn(console, 'error').mockImplementation(() => { /* expected error */ })
   prismaMock.product.findMany.mockRejectedValue(new Error('offline'))
   const response = await GET(new Request('https://shop.test/api/products/suggest?q=shoe'))
   expect(response.headers.get('cache-control')).toBe('no-store')
})

it('ignores forged platform headers and forwarded headers when proxy trust is disabled', async () => {
   vi.stubEnv('VERCEL', '0')
   vi.stubEnv('TRUST_CLOUDFLARE_PROXY', 'false')
   vi.stubEnv('TRUST_PROXY', 'false')
   const consume = vi.spyOn(rateLimit, 'consume').mockResolvedValue({ allowed: true, remaining: 59, retryAfterSeconds: 0 })
   await GET(new Request('https://shop.test/api/products/suggest?q=x', { headers: { 'x-vercel-forwarded-for': 'forged', 'cf-connecting-ip': 'forged', 'x-forwarded-for': 'forged', 'x-real-ip': 'forged' } }))
   expect(consume).toHaveBeenCalledWith('rl:search-suggest:unknown:', rateLimit.SEARCH_SUGGEST_POLICY)
})

import {
   bannersPageUrl,
   buildBannerWhere,
   parseBannerQuery,
} from '@/lib/admin/banners'
import { textSearchOr } from '@/lib/admin/search'

describe('banner query', () => {
   it('normalizes filters and builds a Prisma query', () => {
      const query = parseBannerQuery({
         q: '  sale  ',
         status: 'active',
         category: ' c1 ',
         page: '2',
      })
      expect(query).toEqual({
         q: 'sale',
         status: 'active',
         category: 'c1',
         page: 2,
      })
      const now = new Date('2026-12-28T12:00:00.000Z')
      /* «فعال» means live on the storefront: on AND inside the window. */
      expect(buildBannerWhere(query, now)).toEqual({
         OR: textSearchOr(['label'], 'sale'),
         isActive: true,
         AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
         ],
         categories: { some: { id: 'c1' } },
      })
      /* «غیرفعال» is the exact complement — scheduled and ended included. */
      expect(
         buildBannerWhere(parseBannerQuery({ status: 'inactive' }), now)
      ).toEqual({
         NOT: {
            isActive: true,
            AND: [
               { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
               { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            ],
         },
      })
   })
   it('defaults invalid input and bounds queries', () => {
      expect(
         parseBannerQuery({
            q: '  ',
            status: 'wrong',
            page: '-1',
            category: ' ',
         })
      ).toEqual({
         q: undefined,
         status: undefined,
         category: undefined,
         page: 1,
      })
      expect(
         parseBannerQuery({ page: 'bad', q: 'a'.repeat(110) }).q
      ).toHaveLength(100)
      expect(parseBannerQuery({ page: '0' }).page).toBe(1)
      expect(buildBannerWhere(parseBannerQuery({}))).toEqual({})
   })
   it('preserves URL filters in the page URL', () => {
      expect(bannersPageUrl({ q: 'test', status: '', category: 'c1' }, 2)).toBe(
         '/admin/banners?q=test&category=c1&page=2'
      )
   })
})

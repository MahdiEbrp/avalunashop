import {
   clampPage,
   parseInt32Filter,
   parseInt32Id,
   parsePageParam,
   totalPagesFor,
} from '@/lib/admin/list-query'

describe('parsePageParam', () => {
   it('accepts plain integers, Persian digits included', () => {
      expect(parsePageParam('3')).toBe(3)
      expect(parsePageParam(' 12 ')).toBe(12)
      expect(parsePageParam('۴')).toBe(4)
   })

   it('falls back to page 1 for anything that is not a plain integer', () => {
      expect(parsePageParam()).toBe(1)
      expect(parsePageParam('')).toBe(1)
      expect(parsePageParam('0')).toBe(1)
      expect(parsePageParam('-2')).toBe(1)
      expect(parsePageParam('1.5')).toBe(1)
      expect(parsePageParam('1e3')).toBe(1)
      expect(parsePageParam('abc')).toBe(1)
      expect(parsePageParam('9007199254740993')).toBe(1)
   })
})

describe('clampPage', () => {
   it('brings a page past the end back to the last page', () => {
      expect(clampPage(999, 30, 12)).toBe(3)
      expect(clampPage(999_999_999, 30, 12)).toBe(3)
   })

   it('keeps an in-range page and floors invalid ones at 1', () => {
      expect(clampPage(2, 30, 12)).toBe(2)
      expect(clampPage(0, 30, 12)).toBe(1)
      expect(clampPage(-5, 30, 12)).toBe(1)
   })

   it('treats an empty list as exactly one page', () => {
      expect(clampPage(5, 0, 25)).toBe(1)
      expect(totalPagesFor(0, 25)).toBe(1)
      expect(totalPagesFor(26, 25)).toBe(2)
   })
})

describe('parseInt32Filter', () => {
   it('accepts plain integers inside Int32, Persian digits included', () => {
      expect(parseInt32Filter('2500')).toBe(2500)
      expect(parseInt32Filter('۲۵۰۰')).toBe(2500)
      expect(parseInt32Filter('2147483647')).toBe(2_147_483_647)
      expect(parseInt32Filter('-2147483648')).toBe(-2_147_483_648)
   })

   it('ignores decimals, exponents and out-of-range values', () => {
      /* Each of these used to reach an Int column and 500 in Prisma. */
      expect(parseInt32Filter('2500.5')).toBeUndefined()
      expect(parseInt32Filter('1e3')).toBeUndefined()
      expect(parseInt32Filter('2147483648')).toBeUndefined()
      expect(parseInt32Filter('99999999999999999999')).toBeUndefined()
      expect(parseInt32Filter('abc')).toBeUndefined()
      expect(parseInt32Filter()).toBeUndefined()
   })
})

describe('parseInt32Id', () => {
   it('accepts non-negative plain integers only', () => {
      expect(parseInt32Id('42')).toBe(42)
      expect(parseInt32Id('۴۲')).toBe(42)
      expect(parseInt32Id('1e3')).toBeUndefined()
      expect(parseInt32Id('-1')).toBeUndefined()
      expect(parseInt32Id('2147483648')).toBeUndefined()
   })
})

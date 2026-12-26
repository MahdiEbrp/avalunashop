import { resolveDatabasePoolMax } from '@/lib/database-pool-size'

describe('resolveDatabasePoolMax', () => {
   it.each([
      [undefined, 10],
      ['', 10],
      ['not-a-number', 10],
      ['0', 10],
      ['101', 10],
      ['1', 2],
      ['2', 2],
      ['8', 8],
      ['100', 100],
   ])('resolves DATABASE_POOL_MAX=%j to %i', (value, expected) => {
      expect(resolveDatabasePoolMax(value)).toBe(expected)
   })
})

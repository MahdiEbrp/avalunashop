import { hasActiveOrderFilters, parseOrdersQuery } from '@/lib/admin/orders'

describe('parseOrdersQuery date bounds', () => {
   it('parses Tehran calendar-day bounds', () => {
      const query = parseOrdersQuery({ from: '2026-11-01', to: '2026-11-30' })
      expect(query.from?.toISOString()).toBe('2026-10-31T20:30:00.000Z')
      expect(query.to?.toISOString()).toBe('2026-11-30T20:29:59.999Z')
   })

   it('accepts Persian-digit dates', () => {
      const query = parseOrdersQuery({ from: '۲۰۲۶-۱۱-۰۱', to: '۲۰۲۶-۱۱-۳۰' })
      expect(query.from?.toISOString()).toBe('2026-10-31T20:30:00.000Z')
      expect(query.to?.toISOString()).toBe('2026-11-30T20:29:59.999Z')
      expect(hasActiveOrderFilters(query)).toBe(true)
   })

   it('rejects rollover dates instead of rolling into March', () => {
      const query = parseOrdersQuery({ from: '2026-02-31', to: '2026-02-31' })
      expect(query.from).toBeUndefined()
      expect(query.to).toBeUndefined()
      /* An invalid date is not an active filter. */
      expect(hasActiveOrderFilters(query)).toBe(false)
   })
})

describe('parseOrdersQuery payable bounds', () => {
   it('ignores decimals and out-of-Int32 bounds instead of 500ing', () => {
      const query = parseOrdersQuery({
         minPayable: '2500.5',
         maxPayable: '1e9',
      })

      expect(query.minPayable).toBeUndefined()
      expect(query.maxPayable).toBeUndefined()
      expect(hasActiveOrderFilters(query)).toBe(false)
   })

   it('accepts plain integers and Persian digits', () => {
      const query = parseOrdersQuery({ minPayable: '۲۵۰۰', number: '۴۲' })

      expect(query.minPayable).toBe(2500)
      expect(query.number).toBe(42)
   })

   it('rejects an order number past Int32', () => {
      expect(parseOrdersQuery({ number: '2147483648' }).number).toBeUndefined()
   })
})

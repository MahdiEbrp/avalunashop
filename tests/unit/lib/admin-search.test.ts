/**
 * Persian-aware admin search: the query grows spelling variants instead of
 * the stored text being rewritten.
 */
import { textSearchOr } from '@/lib/admin/search'
import { userSearchWhere } from '@/lib/admin/users'
import { searchVariants } from '@/lib/search'
import { describe, expect, it } from 'vitest'

const containsValues = (clauses: unknown[]) =>
   clauses.flatMap((clause) =>
      Object.values(clause as Record<string, { contains: string }>).map(
         (filter) => filter.contains
      )
   )

describe('searchVariants', () => {
   it('expands Arabic ي/ك to the Persian spelling', () => {
      expect(searchVariants('كيف')).toContain('کیف')
      expect(searchVariants('کیف')).toContain('كيف')
   })

   it('treats space, ZWNJ and joined spellings as one lookup', () => {
      const variants = searchVariants('می رود')
      expect(variants).toContain('می‌رود')
      expect(variants).toContain('میرود')
      expect(searchVariants('می‌رود')).toContain('می رود')
   })

   it('normalizes Persian and Arabic digits to Latin', () => {
      expect(searchVariants('۰۹۱۲')).toEqual(['0912'])
      expect(searchVariants('٠٩١٢')).toEqual(['0912'])
   })
})

describe('textSearchOr', () => {
   it('is empty for an empty query', () => {
      expect(textSearchOr(['name'], '')).toEqual([])
      expect(textSearchOr(['name'], '  ')).toEqual([])
   })

   it('searches every field for every variant', () => {
      const clauses = textSearchOr(['name', 'phone'], '۰۹۱۲')
      expect(clauses).toEqual([
         { name: { contains: '0912', mode: 'insensitive' } },
         { phone: { contains: '0912', mode: 'insensitive' } },
      ])
   })
})

describe('userSearchWhere', () => {
   it('finds a phone typed with Persian digits', () => {
      const where = userSearchWhere('۰۹۱۲۳۴۵')
      expect(containsValues(where.OR ?? [])).toContain('0912345')
   })

   it('finds a Persian name typed on an Arabic keyboard', () => {
      const where = userSearchWhere('علي')
      expect(containsValues(where.OR ?? [])).toContain('علی')
   })
})

import { contentIconSchema } from '@/lib/content-schema'
import { searchIconNames } from '@/lib/icon-search'
import {
   customIconValue,
   isValidIconValue,
   lucideIconValue,
   parseIconValue,
} from '@/lib/icon-value'

describe('icon values', () => {
   it('accepts legacy, lucide, and custom values; rejects the rest', () => {
      expect(isValidIconValue('home')).toBe(true)
      expect(isValidIconValue('none')).toBe(true)
      expect(isValidIconValue('lucide:shopping-bag')).toBe(true)
      expect(isValidIconValue('custom:clx123456789')).toBe(true)
      expect(isValidIconValue('lucide:Bad Name')).toBe(false)
      expect(isValidIconValue('custom:../etc')).toBe(false)
      expect(isValidIconValue('javascript:alert(1)')).toBe(false)
      expect(isValidIconValue('')).toBe(false)
   })

   it('parses each shape and falls back to none for junk', () => {
      expect(parseIconValue('bag')).toEqual({ kind: 'legacy', name: 'bag' })
      expect(parseIconValue(lucideIconValue('heart'))).toEqual({
         kind: 'lucide',
         name: 'heart',
      })
      expect(parseIconValue(customIconValue('clx123456789'))).toEqual({
         kind: 'custom',
         id: 'clx123456789',
      })
      expect(parseIconValue('nope')).toEqual({ kind: 'none' })
   })

   it('content schema keeps old documents valid and accepts new values', () => {
      expect(contentIconSchema.parse('truck')).toBe('truck')
      expect(contentIconSchema.parse('lucide:heart')).toBe('lucide:heart')
      expect(contentIconSchema.parse('custom:clx123456789')).toBe(
         'custom:clx123456789'
      )
      expect(() => contentIconSchema.parse('evil')).toThrow()
   })
})

describe('searchIconNames', () => {
   const names = [
      'heart',
      'heart-pulse',
      'shopping-bag',
      'shopping-cart',
      'home',
      'star',
   ]

   it('finds icons by English prefix and substring', () => {
      expect(searchIconNames(names, 'heart')[0]).toBe('heart')
      expect(searchIconNames(names, 'shop')).toEqual([
         'shopping-bag',
         'shopping-cart',
      ])
   })

   it('finds icons by Persian alias, Arabic-script variants included', () => {
      expect(searchIconNames(names, 'قلب')).toContain('heart')
      expect(searchIconNames(names, 'سبد خرید')[0]).toBe('shopping-bag')
      expect(searchIconNames(names, 'خانه')).toEqual(['home'])
   })

   it('empty query returns the whole catalogue for pagination', () => {
      expect(searchIconNames(names, '')).toEqual(names)
      expect(searchIconNames(names, 'zzzz')).toEqual([])
   })
})

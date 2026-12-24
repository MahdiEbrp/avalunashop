import { MESSAGE_NAMESPACE, FETCH_CACHE_NO_STORE, PERSIAN_FORMAT_LOCALE, RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { describe, expect, it } from 'vitest'

describe('runtime translation and request contracts', () => {
   it('points every namespace at a real Persian message group', () => {
      for (const namespace of Object.values(MESSAGE_NAMESPACE)) {
         let group: unknown = messages
         for (const segment of namespace.split('.')) {
            group =
               group !== null && typeof group === 'object'
                  ? (group as Record<string, unknown>)[segment]
                  : null
         }
         expect(group, namespace).toBeDefined()
         expect(typeof group, namespace).toBe('object')
      }
   })

   it('preserves request cache and number-formatting semantics', () => {
      expect(FETCH_CACHE_NO_STORE).toBe('no-store')
      expect(RESPONSE_CACHE_NO_STORE).toBe('no-store')
      expect(new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(123)).toBe('۱۲۳')
   })
})

import { preferredScrollBehavior } from '@/lib/motion'

it.each([true, false])(
   'reads the current reduced-motion setting: %s',
   (matches) => {
      const matchMedia = vi.fn(() => ({ matches }))
      vi.stubGlobal('matchMedia', matchMedia)
      expect(preferredScrollBehavior()).toBe(matches ? 'auto' : 'smooth')
      expect(matchMedia).toHaveBeenCalledWith(
         '(prefers-reduced-motion: reduce)'
      )
      vi.unstubAllGlobals()
   }
)

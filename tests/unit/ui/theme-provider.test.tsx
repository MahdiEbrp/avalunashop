import { ThemePicker } from '@/components/ui/theme-picker'
import { ThemeProvider } from '@/providers/theme-provider'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/*
 * The real next-themes, not a mock: the bug this pins lived in the wiring
 * between the provider props and the picker. The root layout passed
 * `enableSystem={false}` while the picker offered «سیستم», so choosing it
 * resolved to a literal `system` class on <html> — neither dark nor light,
 * always the light tokens, with the menu claiming otherwise. The props here
 * mirror `src/app/layout.tsx`; `theme-contrast.test.tsx` asserts the layout
 * keeps them.
 */

function stubSystemPreference(dark: boolean) {
   vi.stubGlobal('matchMedia', (query: string) => ({
      matches: dark && query.includes('dark'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
   }))
}

function renderPicker() {
   return render(
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
         <ThemePicker />
      </ThemeProvider>
   )
}

beforeEach(() => {
   document.documentElement.className = ''
   document.documentElement.style.colorScheme = ''
})

describe('theme provider + picker', () => {
   it('follows a dark OS preference on first visit', () => {
      stubSystemPreference(true)
      renderPicker()

      expect(document.documentElement).toHaveClass('dark')
      expect(
         screen.getByRole('menuitemradio', { name: 'سیستم' })
      ).toHaveAttribute('aria-checked', 'true')
   })

   it('follows a light OS preference on first visit', () => {
      stubSystemPreference(false)
      renderPicker()

      expect(document.documentElement).toHaveClass('light')
      expect(document.documentElement).not.toHaveClass('dark')
   })

   it('persists an explicit choice and lets «سیستم» hand control back to the OS', async () => {
      const user = userEvent.setup()
      stubSystemPreference(true)
      renderPicker()
      expect(document.documentElement).toHaveClass('dark')

      await user.click(screen.getByRole('menuitemradio', { name: 'روشن' }))
      expect(document.documentElement).toHaveClass('light')
      expect(document.documentElement).not.toHaveClass('dark')
      expect(localStorage.getItem('theme')).toBe('light')

      await user.click(screen.getByRole('menuitemradio', { name: 'سیستم' }))
      expect(document.documentElement).toHaveClass('dark')
      expect(localStorage.getItem('theme')).toBe('system')
   })

   it('a stored explicit choice wins over the OS preference', () => {
      stubSystemPreference(false)
      localStorage.setItem('theme', 'dark')
      renderPicker()

      expect(document.documentElement).toHaveClass('dark')
      expect(
         screen.getByRole('menuitemradio', { name: 'تیره' })
      ).toHaveAttribute('aria-checked', 'true')
   })
})

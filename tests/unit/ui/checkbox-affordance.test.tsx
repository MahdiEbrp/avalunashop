import { Checkbox } from '@/components/admin/ui/checkbox'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'

describe('checkbox affordance', () => {
   it('renders a square box, not a radio-like circle', () => {
      render(<Checkbox aria-label="جوراب" checked />)
      const box = screen.getByRole('checkbox', { name: 'جوراب' })
      // The control radius token is 8px; on a 16px box that is a perfect
      // circle. The checkbox must use the 4px xs step so multi-select
      // (e.g. product categories) does not read as single-select.
      expect(box.className).toContain('rounded-xs')
      expect(box.className).not.toContain('rounded-sm')
      expect(box.className).not.toContain('rounded-full')
      expect(box).toHaveAttribute('aria-checked', 'true')
   })

   it('keeps the xs radius token below half the checkbox size', () => {
      const css = readFileSync(
         path.join(process.cwd(), 'src/app/globals.css'),
         'utf8'
      )
      const match = /--radius-xs:\s*(\d+)px/.exec(css)
      expect(match).not.toBeNull()
      expect(Number(match?.[1])).toBeLessThan(8)
   })
})

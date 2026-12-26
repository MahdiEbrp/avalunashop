import {
   JalaliDateRangeField,
   jalaliRangeLabel,
} from '@/components/admin/shared/jalali-date-range-field'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

const user = () => userEvent.setup({ pointerEventsCheck: 0 })

function Harness({
   initial = { from: null, to: null },
   onChange = vi.fn(),
   ...props
}: {
   initial?: { from: string | null; to: string | null }
   onChange?: (value: { from: string | null; to: string | null }) => void
} & Record<string, unknown>) {
   const [value, setValue] = useState(initial)
   return (
      <JalaliDateRangeField
         value={value}
         onChange={(next) => {
            setValue(next)
            onChange(next)
         }}
         label="زمان‌بندی نمایش"
         placeholder="بدون محدودیت زمانی"
         allowFutureDays
         {...props}
      />
   )
}

describe('jalaliRangeLabel', () => {
   it('formats both bounds, and open-ended ranges', () => {
      expect(
         jalaliRangeLabel({ from: '2026-11-10', to: '2026-11-15' }, 'از', 'تا')
      ).toBe('۱۹ آبان ۱۴۰۵ – ۲۴ آبان ۱۴۰۵')
      expect(
         jalaliRangeLabel({ from: '2026-11-10', to: null }, 'از', 'تا')
      ).toBe('از ۱۹ آبان ۱۴۰۵')
      expect(
         jalaliRangeLabel({ from: null, to: '2026-11-15' }, 'از', 'تا')
      ).toBe('تا ۲۴ آبان ۱۴۰۵')
      expect(jalaliRangeLabel({ from: null, to: null }, 'از', 'تا')).toBeNull()
   })
})

describe('JalaliDateRangeField', () => {
   it('shows the placeholder when empty and the Jalali range when set', () => {
      const { rerender } = render(<Harness />)
      expect(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      ).toHaveTextContent('بدون محدودیت زمانی')

      rerender(<Harness key="set" initial={{ from: '2026-11-10', to: '2026-11-15' }} />)
      expect(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      ).toHaveTextContent('۱۹ آبان ۱۴۰۵ – ۲۴ آبان ۱۴۰۵')
   })

   it('picks a range on the calendar and applies ISO bounds', async () => {
      const onChange = vi.fn()
      render(<Harness onChange={onChange} />)

      await user().click(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      )
      await user().click(screen.getByRole('button', { name: 'ماه قبل' }))
      await user().click(screen.getByRole('button', { name: '۱۰' }))
      await user().click(screen.getByRole('button', { name: '۱۵' }))
      await user().click(screen.getByRole('button', { name: 'اعمال' }))

      expect(onChange).toHaveBeenCalledTimes(1)
      const value = onChange.mock.calls[0][0] as {
         from: string
         to: string
      }
      expect(value.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(value.to > value.from).toBe(true)
   })

   it('clearable empties both bounds', async () => {
      const onChange = vi.fn()
      render(
         <Harness
            initial={{ from: '2026-11-10', to: '2026-11-15' }}
            onChange={onChange}
            clearable
         />
      )

      await user().click(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      )
      await user().click(screen.getByRole('button', { name: 'پاک‌کردن بازه' }))

      expect(onChange).toHaveBeenCalledWith({ from: null, to: null })
   })

   it('allowPartial applies a single bound and can drop the start', async () => {
      const onChange = vi.fn()
      render(<Harness onChange={onChange} allowPartial />)

      await user().click(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      )
      await user().click(screen.getByRole('button', { name: 'ماه قبل' }))
      await user().click(screen.getByRole('button', { name: '۱۰' }))
      /* One bound is enough when partial ranges are allowed. */
      expect(screen.getByRole('button', { name: 'اعمال' })).toBeEnabled()
      await user().click(screen.getByRole('button', { name: '۱۵' }))
      await user().click(screen.getByRole('button', { name: 'حذف تاریخ شروع' }))
      await user().click(screen.getByRole('button', { name: 'اعمال' }))

      const value = onChange.mock.calls[0][0] as {
         from: string | null
         to: string | null
      }
      expect(value.from).toBeNull()
      expect(value.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
   })

   it('preset chips fire onSelect and close', async () => {
      const onSelect = vi.fn()
      render(
         <Harness
            presets={[{ key: 'next7', label: '۷ روز آینده', onSelect }]}
         />
      )

      await user().click(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      )
      await user().click(screen.getByRole('button', { name: '۷ روز آینده' }))

      expect(onSelect).toHaveBeenCalledTimes(1)
      expect(
         screen.queryByRole('button', { name: 'اعمال' })
      ).not.toBeInTheDocument()
   })

   it('min/max disable days outside the bounds', async () => {
      render(
         <Harness
            initial={{ from: '2026-11-10', to: null }}
            minIso="2026-11-10"
            maxIso="2026-11-20"
            allowPartial
         />
      )

      await user().click(
         screen.getByRole('button', { name: 'زمان‌بندی نمایش' })
      )
      /* آبان ۱۴۰۵: ۱۹ آبان = 10 Nov (min, enabled), ۱۸ آبان is before min. */
      expect(screen.getByRole('button', { name: '۱۸' })).toBeDisabled()
      expect(screen.getByRole('button', { name: '۱۹' })).toBeEnabled()
      /* ۳۰ آبان = 21 Nov, after max. */
      expect(screen.getByRole('button', { name: '۳۰' })).toBeDisabled()
   })
})

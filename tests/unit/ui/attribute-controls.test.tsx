import { JalaliDateField } from '@/app/admin/(dashboard)/products/[productId]/components/steps/jalali-date-field'
import type { AdminAttributeDefinition } from '@/lib/product-wizard'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

const definition = (
   overrides: Partial<AdminAttributeDefinition> = {}
): AdminAttributeDefinition =>
   ({
      id: 'd-num',
      name: 'وزن',
      type: 'NUMBER',
      unit: null,
      isFilterable: false,
      isRequired: false,
      isActive: true,
      showOnProductPage: true,
      options: [],
      categories: [],
      ...overrides,
   })

/** Mounts the field and keeps the committed value, the way the step does. */
function DateHarness({
   initial,
}: Readonly<{ initial?: string }>) {
   const [value, setValue] = useState<string | undefined>(initial)

   return (
      <div>
         <JalaliDateField
            value={value}
            disabled={false}
            label="تاریخ تولید"
            onChange={setValue}
         />
         <output data-testid="iso">{value ?? ''}</output>
      </div>
   )
}

/* Radix Select: open the combobox, then pick the option by its label —
   years and days are labelled in Persian numerals (the year carries its
   thousands separator, «۱٬۴۰۵»), months by name. */
const pickDatePart = async (
   user: ReturnType<typeof userEvent.setup>,
   label: string,
   option: string
) => {
   await user.click(screen.getByRole('combobox', { name: label }))
   await user.click(await screen.findByRole('option', { name: option }))
}

const dayOptions = async (user: ReturnType<typeof userEvent.setup>) => {
   await user.click(screen.getByRole('combobox', { name: 'روز' }))
   const optionElements = await screen.findAllByRole('option')
   const options = optionElements.map((option) => option.textContent)
   await user.keyboard('{Escape}')
   return options
}

describe('JalaliDateField', () => {
   it('says so when no date is chosen', () => {
      render(<DateHarness />)

      expect(screen.getByText('تاریخی انتخاب نشده است.')).toBeInTheDocument()
   })

   it('builds a date from three picks', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      /* 13 Azar 1405 is 4 December 2026 — today, in the other calendar. */
      await pickDatePart(user, 'سال', '۱٬۴۰۵')
      await pickDatePart(user, 'ماه', 'آذر')
      await pickDatePart(user, 'روز', '۱۳')

      expect(screen.getByTestId('iso')).toHaveTextContent('2026-12-04')
   })

   it('keeps a half-picked date on screen', async () => {
      /* The bug this exists for: the boxes were controlled by the committed
         ISO value, which cannot exist until all three parts are set — so the
         year snapped back to empty after one pick and the field could never be
         filled. */
      const user = userEvent.setup()
      render(<DateHarness />)

      await pickDatePart(user, 'سال', '۱٬۴۰۵')

      expect(screen.getByRole('combobox', { name: 'سال' })).toHaveTextContent('۱٬۴۰۵')
      expect(screen.getByTestId('iso')).toHaveTextContent('')
   })

   it('shows a stored day in both calendars', () => {
      render(<DateHarness initial="2026-12-04" />)

      expect(
         screen.getByText('۱۳ آذر ۱۴۰۵ · 2026-12-04')
      ).toBeInTheDocument()
   })

   it('opens on the year of the stored date', () => {
      render(<DateHarness initial="2026-12-04" />)

      expect(screen.getByRole('combobox', { name: 'سال' })).toHaveTextContent('۱٬۴۰۵')
      expect(screen.getByRole('combobox', { name: 'ماه' })).toHaveTextContent('آذر')
      expect(screen.getByRole('combobox', { name: 'روز' })).toHaveTextContent('۱۳')
   })

   it('offers 31 days in the first half of the year', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      await pickDatePart(user, 'سال', '۱٬۴۰۵')
      await pickDatePart(user, 'ماه', 'فروردین')

      expect(await dayOptions(user)).toContain('۳۱')
   })

   it('offers 30 days in Mehr', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      await pickDatePart(user, 'سال', '۱٬۴۰۵')
      await pickDatePart(user, 'ماه', 'مهر')

      expect(await dayOptions(user)).not.toContain('۳۱')
   })

   it('offers 30 days in Esfand of a leap year and 29 otherwise', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      /* 1403 is leap. */
      await pickDatePart(user, 'سال', '۱٬۴۰۳')
      await pickDatePart(user, 'ماه', 'اسفند')

      expect(await dayOptions(user)).toContain('۳۰')

      /* 1402 is not. */
      await pickDatePart(user, 'سال', '۱٬۴۰۲')
      await pickDatePart(user, 'ماه', 'اسفند')
      await pickDatePart(user, 'روز', '۲۹')

      expect(await dayOptions(user)).not.toContain('۳۰')
   })

   it('clears the date', async () => {
      const user = userEvent.setup()
      render(<DateHarness initial="2026-12-04" />)

      await user.click(screen.getByRole('button', { name: 'پاک کردن تاریخ' }))

      expect(screen.getByTestId('iso')).toHaveTextContent('')
      expect(screen.getByText('تاریخی انتخاب نشده است.')).toBeInTheDocument()
   })

   it('drops a day the new month does not have', async () => {
      const user = userEvent.setup()
      /* 31 Ordibehesht, then switch to Mehr, which has 30 days. */
      render(<DateHarness initial="2026-05-21" />)

      await pickDatePart(user, 'ماه', 'مهر')

      /* The day box must not still claim the 31st. */
      expect(screen.getByRole('combobox', { name: 'روز' })).not.toHaveTextContent('۳۱')
   })

   it('keeps a year picked on an empty field', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      await pickDatePart(user, 'سال', '۱٬۴۰۵')

      /* The field is controlled by the *committed* ISO value, which cannot
         exist until month and day are set. Without the partial-date state the
         year would snap back to empty and the date could not be entered at
         all. */
      expect(screen.getByRole('combobox', { name: 'سال' })).toHaveTextContent('۱٬۴۰۵')
      expect(screen.getByTestId('iso')).toHaveTextContent('')
   })

   it('keeps a month picked on an empty field', async () => {
      const user = userEvent.setup()
      render(<DateHarness />)

      /* The same partial-date path, entered from the month instead of the
         year — every one of the three boxes must hold its own pick. */
      await pickDatePart(user, 'ماه', 'آذر')

      expect(screen.getByRole('combobox', { name: 'ماه' })).toHaveTextContent('آذر')
      expect(screen.getByTestId('iso')).toHaveTextContent('')
   })

   it('labels every control for a screen reader', () => {
      render(<DateHarness />)

      expect(screen.getByLabelText('سال')).toBeInTheDocument()
      expect(screen.getByLabelText('ماه')).toBeInTheDocument()
      expect(screen.getByLabelText('روز')).toBeInTheDocument()
      expect(
         screen.getByRole('group', { name: 'تاریخ تولید' })
      ).toBeInTheDocument()
   })
})

describe('number field', () => {
   it('accepts a number typed in Persian', async () => {
      const user = userEvent.setup()
      const onPatch = vi.fn()

      const { AttributeValueInput } = await import(
         '@/app/admin/(dashboard)/products/[productId]/components/steps/attribute-fields'
      )

      render(
         <AttributeValueInput
            definition={definition()}
            draft={undefined}
            disabled={false}
            onPatch={onPatch}
         />
      )

      /* The old `type="number"` threw these away and left the box empty. */
      await user.type(screen.getByLabelText('وزن'), '۱۲')

      expect(onPatch).toHaveBeenLastCalledWith({ number: 12 })
   })

   it('uses a decimal keyboard on a phone', async () => {
      const { AttributeValueInput } = await import(
         '@/app/admin/(dashboard)/products/[productId]/components/steps/attribute-fields'
      )

      render(
         <AttributeValueInput
            definition={definition()}
            draft={{ definitionId: 'd-num', number: 1200 }}
            disabled={false}
            onPatch={vi.fn()}
         />
      )

      const input = screen.getByLabelText('وزن')
      expect(input).toHaveAttribute('inputmode', 'decimal')
      expect(input).not.toHaveAttribute('type', 'number')
   })

   it('shows the stored value with Persian digits', async () => {
      const { AttributeValueInput } = await import(
         '@/app/admin/(dashboard)/products/[productId]/components/steps/attribute-fields'
      )

      render(
         <AttributeValueInput
            definition={definition()}
            draft={{ definitionId: 'd-num', number: 1200 }}
            disabled={false}
            onPatch={vi.fn()}
         />
      )

      expect(screen.getByLabelText('وزن')).toHaveValue('۱٬۲۰۰')
   })

   it('names the unit as the field’s description', async () => {
      const { AttributeValueInput } = await import(
         '@/app/admin/(dashboard)/products/[productId]/components/steps/attribute-fields'
      )

      render(
         <AttributeValueInput
            definition={definition({ unit: 'کیلوگرم' })}
            draft={undefined}
            disabled={false}
            onPatch={vi.fn()}
         />
      )

      const input = screen.getByLabelText('وزن')
      const describedBy = input.getAttribute('aria-describedby')

      expect(describedBy).toBeTruthy()
      expect(
         document.querySelector(`#${CSS.escape(describedBy ?? '')}`)
      ).toHaveTextContent('کیلوگرم')
   })
})

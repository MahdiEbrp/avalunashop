import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { render, screen } from '@testing-library/react'
import { createRef } from 'react'

// These wrappers intentionally preserve the native form contract while keeping
// raw JSX out of application code. In particular, a bare button in a form must
// still submit, and hidden/checkbox inputs must not inherit text-field sizing.
describe('form control boundaries', () => {
   it('preserves default button submit behavior and forwards attributes', () => {
      render(<ButtonBase name="action">Save</ButtonBase>)
      const button = screen.getByRole('button', { name: 'Save' })
      expect(button).not.toHaveAttribute('type')
      expect(button).toHaveAttribute('name', 'action')
   })

   it('keeps checkbox, file and hidden inputs native-sized', () => {
      const ref = createRef<HTMLInputElement>()
      const { container } = render(
         <>
            <ControlInput ref={ref} type="checkbox" name="agree" />
            <ControlInput type="file" name="upload" />
            <ControlInput type="hidden" name="sort" value="newest" />
         </>
      )
      expect(ref.current).toHaveAttribute('type', 'checkbox')
      expect(ref.current).not.toHaveClass('w-full')
      expect(container.querySelector('input[type="file"]')).not.toHaveClass(
         'w-full'
      )
      expect(container.querySelector('input[type="hidden"]')).toHaveAttribute(
         'value',
         'newest'
      )
   })

   it('forwards textarea semantics to the underlying control', () => {
      const areaRef = createRef<HTMLTextAreaElement>()
      render(
         <>
            <ControlTextarea
               ref={areaRef}
               name="description"
               defaultValue="hello"
            />
         </>
      )
      expect(areaRef.current).toHaveValue('hello')
   })
})

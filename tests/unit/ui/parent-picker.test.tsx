import { ParentPicker } from '@/app/admin/(dashboard)/categories/components/parent-picker'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const categories = [
   { id: 'root', title: 'Root', parentId: null },
   { id: 'child', title: 'Child', parentId: 'root' },
   { id: 'other', title: 'Other', parentId: null },
]

it('selects a category and clears the parent back to root', async () => {
   const onChange = vi.fn()
   const user = userEvent.setup({ pointerEventsCheck: 0 })
   const { rerender } = render(<ParentPicker categories={categories} value={null} onChange={onChange} disabled={false} />)
   await user.click(screen.getByRole('combobox'))
   await user.click(screen.getByRole('option', { name: 'Other' }))
   expect(onChange).toHaveBeenLastCalledWith('other')
   rerender(<ParentPicker categories={categories} value="other" onChange={onChange} disabled={false} />)
   await user.click(screen.getByRole('combobox'))
   const options = screen.getAllByRole('option')
   await user.click(options[0])
   expect(onChange).toHaveBeenLastCalledWith(null)
})

it('excludes the current category and all descendants to prevent cycles', async () => {
   const user = userEvent.setup({ pointerEventsCheck: 0 })
   render(<ParentPicker categories={categories} value={null} onChange={vi.fn()} disabled={false} excludeId="root" />)
   await user.click(screen.getByRole('combobox'))
   expect(screen.queryByRole('option', { name: 'Root' })).not.toBeInTheDocument()
   expect(screen.queryByRole('option', { name: /Child/ })).not.toBeInTheDocument()
   expect(screen.getByRole('option', { name: 'Other' })).toBeInTheDocument()
})

it('does not permit edits when disabled', () => {
   render(<ParentPicker categories={[]} value={null} onChange={vi.fn()} disabled />)
   expect(screen.getByRole('combobox')).toBeDisabled()
})

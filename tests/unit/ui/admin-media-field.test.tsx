import { MediaField } from '@/components/admin/shared/media-field'
import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'

vi.mock('@/components/admin/shared/image-upload', () => ({
   default: ({
      onChange,
      showGallery,
   }: {
      onChange: (url: string) => void
      showGallery: boolean
   }) => (
      <button
         type="button"
         data-gallery={String(showGallery)}
         onClick={() => {
            onChange('/new.webp')
         }}
      >
         upload mock
      </button>
   ),
}))

describe('MediaField', () => {
   it('aligns upload and library controls on one baseline row', () => {
      render(<MediaField value={[]} onChange={vi.fn()} onRemove={vi.fn()} />)
      const row = screen.getByRole('button', {
         name: 'upload mock',
      }).parentElement
      expect(row?.className).toContain('items-stretch')
      expect(row?.className).toContain('min-h-11')
      expect(
         screen.getByRole('button', { name: 'کتابخانهٔ رسانه' }).className
      ).toContain('min-h-11')
   })

   it('offers the shared library beside the uploader', () => {
      render(<MediaField value={[]} onChange={vi.fn()} onRemove={vi.fn()} />)
      expect(
         screen.getByRole('button', { name: 'کتابخانهٔ رسانه' })
      ).toBeVisible()
      expect(
         screen.getByRole('button', { name: 'upload mock' })
      ).toHaveAttribute('data-gallery', 'true')
   })

   it('can hide the gallery and the library while preserving upload callbacks', () => {
      const onChange = vi.fn()
      render(
         <MediaField
            value={[]}
            onChange={onChange}
            onRemove={vi.fn()}
            showGallery={false}
            showLibrary={false}
         />
      )

      expect(
         screen.queryByRole('button', { name: 'کتابخانهٔ رسانه' })
      ).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'upload mock' }))
      expect(onChange).toHaveBeenCalledWith('/new.webp')
   })
})

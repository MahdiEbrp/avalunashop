import { ExportMenu } from '@/components/admin/shared/export-menu'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/components/ui/dropdown-menu', () => ({
   DropdownMenu: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
   ),
   DropdownMenuContent: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
   ),
   DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
   ),
   DropdownMenuItem: ({
      children,
      onSelect,
   }: {
      children: React.ReactNode
      onSelect: () => void
   }) => (
      <button type="button" onClick={onSelect}>
         {children}
      </button>
   ),
}))
const translate = (key: string) => key
vi.mock('next-intl', async (importOriginal) => ({
   ...(await importOriginal<typeof import('next-intl')>()),
   useTranslations: () => translate,
}))

it('offers three formats, drops page params, downloads the chosen extension and warns about truncation', async () => {
   const fetchMock = vi
      .fn()
      .mockResolvedValue(
         new Response('file', { headers: { 'X-Export-Truncated': '1' } })
      )
   vi.stubGlobal('fetch', fetchMock)
   const createObjectURL = vi.fn().mockReturnValue('blob:test-file')
   const revokeObjectURL = vi.fn()
   Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
   })
   Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
   })
   const downloads: string[] = []
   const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {
         const anchor = document.querySelector<HTMLAnchorElement>('a[download]')
         if (anchor) downloads.push(anchor.download)
      })
   render(
      <ExportMenu
         count={12}
         endpoint="/api/admin/banners/export"
         filename="banners.csv"
         label="Export"
         formats={['xlsx', 'csv-semicolon', 'csv']}
         params={{ q: 'حراج', page: '5' }}
      />
   )
   expect(
      screen.getByRole('button', { name: 'exportXlsxFile' })
   ).toBeInTheDocument()
   expect(
      screen.getByRole('button', { name: 'exportCsvSemicolonFile' })
   ).toBeInTheDocument()
   expect(
      screen.getByRole('button', { name: 'exportCsvCommaFile' })
   ).toBeInTheDocument()
   fireEvent.click(screen.getByRole('button', { name: 'exportXlsxFile' }))
   await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce()
   })
   const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
   expect(url.searchParams.get('format')).toBe('xlsx')
   expect(url.searchParams.get('q')).toBe('حراج')
   expect(url.searchParams.has('page')).toBe(false)
   await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('exportTruncated')
   )
   expect(click).toHaveBeenCalledOnce()
   expect(downloads).toEqual(['banners.xlsx'])
   expect(createObjectURL).toHaveBeenCalledOnce()
   expect(revokeObjectURL).not.toHaveBeenCalled()
})

import { SpecPresetsRow } from '@/app/admin/(dashboard)/products/[productId]/components/steps/spec-presets-row'
import { TechSpecsTable } from '@/components/product/tech-specs-table'
import type { AdminAttributeDefinition } from '@/lib/product-wizard'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))

const definition = (
   overrides: Partial<AdminAttributeDefinition>
): AdminAttributeDefinition => ({
   id: 'd1',
   name: 'وزن',
   type: 'TEXT',
   unit: null,
   isFilterable: false,
   isRequired: false,
   isActive: true,
   showOnProductPage: true,
   options: [],
   categories: [],
   ...overrides,
})

describe('SpecPresetsRow', () => {
   afterEach(() => {
      vi.unstubAllGlobals()
   })

   it('offers missing presets and hides ones already present', () => {
      render(
         <SpecPresetsRow
            definitions={[
               definition({ id: 'm', key: 'material', name: 'جنس' }),
               definition({ id: 'w', name: 'روش شستشو' }),
            ]}
            disabled={false}
            onCreated={vi.fn()}
         />
      )
      expect(screen.getByText('مشخصات آمادهٔ جوراب')).toBeInTheDocument()
      expect(
         screen.queryByRole('button', { name: 'افزودن مشخصهٔ جنس' })
      ).not.toBeInTheDocument()
      expect(
         screen.queryByRole('button', { name: 'افزودن مشخصهٔ روش شستشو' })
      ).not.toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'افزودن مشخصهٔ نوع ساق' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'افزودن مشخصهٔ اصالت و گارانتی' })
      ).toBeInTheDocument()
   })

   it('one tap creates the group then the definition with ready options', async () => {
      const calls: { url: string; body?: Record<string, unknown> }[] = []
      vi.stubGlobal(
         'fetch',
         vi.fn((url: string, init?: RequestInit) => {
            const body = init?.body
               ? (JSON.parse(init.body as string) as Record<string, unknown>)
               : undefined
            calls.push({ url, body })
            if (url === '/api/admin/attribute-groups' && !init?.method) {
               return Promise.resolve(Response.json([]))
            }
            if (url === '/api/admin/attribute-groups') {
               return Promise.resolve(
                  Response.json(
                     { id: 'g-general', name: body?.name },
                     { status: 201 }
                  )
               )
            }
            return Promise.resolve(
               Response.json({ id: 'def-material' }, { status: 201 })
            )
         })
      )
      const onCreated = vi.fn()
      const user = userEvent.setup()
      render(
         <SpecPresetsRow
            definitions={[]}
            disabled={false}
            onCreated={onCreated}
         />
      )

      await user.click(screen.getByRole('button', { name: 'افزودن مشخصهٔ جنس' }))

      await waitFor(() => {
         expect(onCreated).toHaveBeenCalledOnce()
      })
      expect(calls.map((call) => call.url)).toEqual([
         '/api/admin/attribute-groups',
         '/api/admin/attribute-groups',
         '/api/admin/attributes',
      ])
      expect(calls[2].body).toMatchObject({
         name: 'جنس',
         key: 'material',
         type: 'MULTI_SELECT',
         isGlobal: true,
         isRequired: false,
         groupId: 'g-general',
      })
      expect(calls[2].body?.options).toContainEqual({
         label: 'پنبه',
         value: 'پنبه',
      })
   })
})

describe('TechSpecsTable preset icons', () => {
   it('renders an icon for preset rows and none for hand-made rows', () => {
      const { container } = render(
         <TechSpecsTable
            title="مشخصات فنی"
            groups={[
               {
                  title: 'مشخصات کلی',
                  rows: [
                     { label: 'جنس', value: 'پنبه', key: 'material' },
                     { label: 'روش شستشو', value: 'آب سرد', key: 'washing' },
                     { label: 'ویژگی دستی', value: 'مقدار', key: 'custom' },
                  ],
               },
            ]}
         />
      )
      expect(screen.getByText('جنس')).toBeInTheDocument()
      expect(screen.getByText('پنبه')).toBeInTheDocument()
      expect(container.querySelectorAll('svg')).toHaveLength(2)
   })

   it('renders nothing when no spec is filled', () => {
      const { container } = render(
         <TechSpecsTable title="مشخصات فنی" groups={[]} />
      )
      expect(container).toBeEmptyDOMElement()
   })
})

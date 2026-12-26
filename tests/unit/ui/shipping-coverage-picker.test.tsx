import {
   CoveragePicker,
   type CoverageSelection,
   splitLegacyAllowedCities,
} from '@/app/admin/(dashboard)/shipping/components/coverage-picker'
import { ShippingForm } from '@/app/admin/(dashboard)/shipping/components/shipping-form'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

vi.mock('react-hot-toast', () => ({ toast: { success: vi.fn() } }))
vi.mock('next/navigation', async () => {
   const navigation = await import('../support/navigation')
   return { ...navigation, useRouter: () => navigation.routerMock }
})

const TEHRAN_PROVINCE = 'amar-p-23'
const TEHRAN_CITY = 'amar-c-2301021576'
const KARAJ_CITY = 'amar-c-3001011590'

function Harness({
   initial = { provinceIds: [], cityIds: [], legacyCities: [] },
}: Readonly<{ initial?: CoverageSelection }>) {
   const [selection, setSelection] = useState(initial)
   return <CoveragePicker {...selection} onChange={setSelection} />
}

describe('splitLegacyAllowedCities', () => {
   it('maps unambiguous names to city IDs and keeps the rest', () => {
      expect(
         splitLegacyAllowedCities(['تهران', 'اردکان', 'شهر ناموجود'], [])
      ).toEqual({
         cityIds: [TEHRAN_CITY],
         legacyCities: ['اردکان', 'شهر ناموجود'],
      })
   })

   it('does not duplicate an already-selected city', () => {
      expect(splitLegacyAllowedCities(['تهران'], [TEHRAN_CITY])).toEqual({
         cityIds: [TEHRAN_CITY],
         legacyCities: [],
      })
   })
})

describe('CoveragePicker', () => {
   it('shows the empty-means-all state with no selection', () => {
      render(<Harness />)
      expect(
         screen.getByText('همه استان‌ها و شهرها (بدون محدودیت)')
      ).toBeInTheDocument()
      expect(screen.queryByLabelText('تهران')).not.toBeInTheDocument()
   })

   it('finds a city with Arabic kaf/yeh spelling and selects it', () => {
      render(<Harness />)
      fireEvent.change(screen.getByLabelText('جستجوی استان یا شهر'), {
         target: { value: 'كرج' },
      })
      fireEvent.click(screen.getByLabelText('کرج'))
      expect(screen.getByLabelText('کرج')).toBeChecked()
      expect(screen.getByText('البرز — کرج')).toBeInTheDocument()
      expect(screen.getByText(/۱ شهر انتخاب‌شده/)).toBeInTheDocument()
   })

   it('selects and clears all cities of one province', () => {
      render(<Harness />)
      fireEvent.click(screen.getByRole('button', { name: 'نمایش شهرهای قم' }))
      fireEvent.click(screen.getByLabelText('انتخاب همه شهرهای استان'))
      expect(screen.getByText(/۶ شهر انتخاب‌شده/)).toBeInTheDocument()
      fireEvent.click(screen.getByLabelText('حذف همه شهرهای استان'))
      expect(
         screen.getByText('همه استان‌ها و شهرها (بدون محدودیت)')
      ).toBeInTheDocument()
   })

   it('removes a selected city from its chip', () => {
      render(
         <Harness
            initial={{
               provinceIds: [TEHRAN_PROVINCE],
               cityIds: [TEHRAN_CITY, KARAJ_CITY],
               legacyCities: [],
            }}
         />
      )
      expect(screen.getByText('تهران — تهران')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'حذف البرز — کرج' }))
      expect(screen.queryByText('البرز — کرج')).not.toBeInTheDocument()
      expect(screen.getByText(/۱ شهر انتخاب‌شده/)).toBeInTheDocument()
   })

   it('collapses many chips behind a show-all toggle', () => {
      render(<Harness />)
      fireEvent.click(
         screen.getByRole('button', { name: 'نمایش شهرهای تهران' })
      )
      fireEvent.click(screen.getByLabelText('انتخاب همه شهرهای استان'))
      expect(
         screen.getAllByRole('button', { name: /^حذف تهران —/ })
      ).toHaveLength(12)
      fireEvent.click(
         screen.getByRole('button', { name: 'نمایش همه‌ی ۴۶ انتخاب' })
      )
      expect(
         screen.getAllByRole('button', { name: /^حذف تهران —/ })
      ).toHaveLength(46)
      fireEvent.click(screen.getByRole('button', { name: 'نمایش کمتر' }))
      expect(
         screen.getAllByRole('button', { name: /^حذف تهران —/ })
      ).toHaveLength(12)
      expect(
         screen.getByRole('button', { name: 'پاک‌کردن همه انتخاب‌ها' })
      ).toBeInTheDocument()
   })

   it('marks selected rows with the accent background, not a border', () => {
      render(
         <Harness
            initial={{
               provinceIds: [TEHRAN_PROVINCE],
               cityIds: [TEHRAN_CITY],
               legacyCities: [],
            }}
         />
      )
      const provinceLabel = screen.getByLabelText(/تهران.*شهر/).closest('label')
      expect(provinceLabel).toHaveClass('bg-accent')
      expect(provinceLabel?.className).not.toMatch(/border/)
      fireEvent.click(
         screen.getByRole('button', { name: 'نمایش شهرهای تهران' })
      )
      const cityLabel = screen.getByLabelText('تهران').closest('label')
      expect(cityLabel).toHaveClass('bg-accent')
   })

   it('gives the search textbox a distinct background instead of a border', () => {
      render(<Harness />)
      const search = screen.getByLabelText('جستجوی استان یا شهر')
      expect(search).toHaveClass('border-transparent')
      expect(search).toHaveClass('bg-muted')
      expect(search).toHaveClass('focus-visible:bg-accent')
      expect(search).toHaveClass('focus-visible:border-transparent')
   })

   it('pre-selects stored provinces and cities when editing', () => {
      render(
         <Harness
            initial={{
               provinceIds: [TEHRAN_PROVINCE],
               cityIds: [TEHRAN_CITY],
               legacyCities: [],
            }}
         />
      )
      expect(screen.getByLabelText(/تهران.*شهر/)).toBeChecked()
      fireEvent.click(
         screen.getByRole('button', { name: 'نمایش شهرهای تهران' })
      )
      expect(screen.getByLabelText('تهران')).toBeChecked()
   })
})

describe('ShippingForm legacy allowedCities', () => {
   it('maps unambiguous names, preserves ambiguous ones in the payload', async () => {
      const fetchMock = vi.fn(() =>
         Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ id: 'sm1' }),
         })
      )
      vi.stubGlobal('fetch', fetchMock)
      render(
         <ShippingForm
            initialData={{
               id: 'sm1',
               code: 'post',
               title: 'پست',
               description: null,
               type: 'FlatRate',
               amount: 45_000,
               freeAbove: null,
               sortOrder: 0,
               allowedCities: ['تهران', 'اردکان'],
            }}
         />
      )
      const user = userEvent.setup()
      await user.click(
         screen.getByRole('button', { name: 'ادامه: قیمت و شرایط' })
      )
      await user.click(
         screen.getByRole('button', { name: 'ادامه: پوشش و هزینه' })
      )
      expect(screen.getByText('تهران — تهران')).toBeInTheDocument()
      expect(screen.getByText(/شهرهای ثبت‌شده با نام/)).toBeInTheDocument()

      await user.click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      fireEvent.submit(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
      await waitFor(() => {
         expect(toast.success).toHaveBeenCalled()
      })
      const body = JSON.parse(fetchMock.mock.calls[0][1].body)
      expect(body.allowedCityIds).toEqual([TEHRAN_CITY])
      expect(body.allowedCities).toEqual(['اردکان'])
      vi.unstubAllGlobals()
   })
})

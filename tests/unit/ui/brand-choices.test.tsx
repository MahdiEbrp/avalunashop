import { BrandChoices } from '@/app/(store)/(routes)/products/components/brand-choices'
import { fireEvent, render, screen } from '@testing-library/react'

import { routerMock, usePathname, useSearchParams } from '../support/navigation'

vi.mock('next/navigation', () => import('../support/navigation'))

const brands = Array.from({ length: 12 }, (_, i) => ({ id: `b${i}`, title: `برند ${i}`, productCount: i }))

beforeEach(() => {
   usePathname.mockReturnValue('/products')
   useSearchParams.mockReturnValue(new URLSearchParams('category=mobile&q=phone&sort=cheapest&page=3&brand=b0'))
})

it('preserves other filters, resets pagination and supports multiple brands', () => {
   render(<BrandChoices brands={brands} selected="b0" />)
   fireEvent.click(screen.getAllByRole('checkbox')[1])
   const [url] = routerMock.replace.mock.lastCall ?? ['']
   const params = new URL(url, 'https://local.test').searchParams
   expect(params.get('brand')).toBe('b0,b1')
   expect(params.has('page')).toBe(false)
   expect(params.get('category')).toBe('mobile')
   expect(params.get('q')).toBe('phone')
   expect(params.get('sort')).toBe('cheapest')
   expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
   expect(screen.getAllByRole('checkbox')[1]).toBeChecked()
})

it('exposes brands after the eighth and searches the entire list', () => {
   render(<BrandChoices brands={brands} />)
   expect(screen.getAllByRole('checkbox')).toHaveLength(8)
   fireEvent.click(screen.getByRole('button', { name: 'بیشتر…' }))
   expect(screen.getAllByRole('checkbox')).toHaveLength(12)
   fireEvent.click(screen.getByRole('button', { name: 'نمایش کمتر' }))
   fireEvent.change(screen.getByRole('textbox', { name: 'جست‌وجوی برند' }), { target: { value: 'برند 11' } })
   expect(screen.getAllByRole('checkbox')).toHaveLength(1)
   expect(screen.getByText('برند 11')).toBeInTheDocument()
})

it('removes the last selection without leaving an empty brand parameter', () => {
   render(<BrandChoices brands={brands} selected="b0" />)
   fireEvent.click(screen.getAllByRole('checkbox')[0])
   expect(routerMock.replace.mock.lastCall?.[0]).toBe('/products?category=mobile&q=phone&sort=cheapest')
})

it('returns to the bare pathname when the final filter is removed', () => {
   useSearchParams.mockReturnValue(new URLSearchParams('brand=b0&page=2'))
   render(<BrandChoices brands={[{ id: 'b0', title: 'برند' }]} selected="b0" />)
   fireEvent.click(screen.getByRole('checkbox'))
   expect(routerMock.replace).toHaveBeenLastCalledWith('/products', { scroll: false })
})

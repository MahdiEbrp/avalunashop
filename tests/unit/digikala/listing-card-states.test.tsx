import { ProductCard } from '@/components/product/product-card'
import type { ProductSummary } from '@/types/product'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: false }),
}))

const product: ProductSummary = {
   id: 'one',
   title: 'گردنبند',
   description: '',
   brand: null,
   categories: [],
   price: 100,
   discount: 20,
   stock: 0,
   isAvailable: true,
   isFastDelivery: true,
   images: [],
}

it('treats zero-stock available products as unavailable without sale or delivery promises', () => {
   render(<ProductCard product={product} />)
   expect(screen.getByText('ناموجود')).toBeInTheDocument()
   expect(screen.queryByText('تومان')).not.toBeInTheDocument()
   expect(screen.queryByText(/٪/)).not.toBeInTheDocument()
   expect(screen.queryByText(/ارسال سریع/)).not.toBeInTheDocument()
   expect(screen.queryByText(/باقی مانده/)).not.toBeInTheDocument()
})

it('gives hearts a product-specific accessible name in multi-product rails', () => {
   render(
      <>
         <ProductCard product={{ ...product, stock: 2 }} />
         <ProductCard
            product={{ ...product, id: 'two', title: 'دستبند', stock: 6 }}
         />
      </>
   )
   expect(
      screen.getByRole('button', { name: 'افزودن به علاقه‌مندی‌ها: گردنبند' })
   ).toBeInTheDocument()
   expect(
      screen.getByRole('button', { name: 'افزودن به علاقه‌مندی‌ها: دستبند' })
   ).toBeInTheDocument()
   expect(screen.getByText('فقط ۲ عدد باقی مانده')).toBeInTheDocument()
})

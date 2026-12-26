import { ProductCard } from '@/components/product/product-card'
import type { ProductSummary } from '@/types/product'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: false }),
}))

const variantProduct: ProductSummary = {
   id: 'sock-1',
   title: 'جوراب نخی ساق‌دار',
   description: '',
   brand: { id: 'b1', title: 'آوالونا', logo: null },
   categories: [{ id: 'c1', title: 'جوراب مردانه' }],
   price: 100_000,
   discount: 10_000,
   stock: 9,
   isAvailable: true,
   isFastDelivery: false,
   images: [],
   rating: { average: 4.5, count: 12, distribution: [0, 0, 0, 6, 6] },
   variantSummary: {
      count: 6,
      availableCount: 5,
      axes: [
         {
            title: 'سایز',
            values: [
               { value: '۴۰', available: true },
               { value: '۴۱', available: true },
               { value: '۴۲', available: false },
               { value: '۴۳', available: true },
               { value: '۴۴', available: true },
               { value: '۴۵', available: true },
            ],
         },
         {
            title: 'رنگ',
            values: [
               { value: 'مشکی', colorCode: '#111111', available: true },
               { value: 'سفید', colorCode: '#ffffff', available: true },
            ],
         },
      ],
      minFinalPrice: 90_000,
      maxFinalPrice: 150_000,
      maxDiscountPercent: 50,
   },
}

describe('richer product card', () => {
   it('shows brand, category, rating, chips, count, range and up-to badge', () => {
      render(<ProductCard product={variantProduct} />)

      expect(screen.getByRole('link', { name: 'آوالونا' })).toHaveAttribute(
         'href',
         expect.stringContaining('/products?brand=')
      )
      expect(
         screen.getByRole('link', { name: 'جوراب مردانه' })
      ).toHaveAttribute('href', expect.stringContaining('/products?category='))
      expect(screen.getByText('سایز')).toBeInTheDocument()
      expect(screen.getByText('رنگ')).toBeInTheDocument()
      expect(screen.getByText('مشکی')).toBeInTheDocument()
      /* Sold-out size is present but struck through. */
      expect(screen.getByText('۴۲')).toHaveClass('line-through')
      /* Six sizes, four chips, one overflow chip. */
      expect(screen.queryByText('۴۵')).not.toBeInTheDocument()
      expect(screen.getByText('+۲')).toBeInTheDocument()
      expect(screen.getByText('۶ تنوع')).toBeInTheDocument()
      /* Price range across buyable variants, not just the cheapest. */
      expect(screen.getByText('از')).toBeInTheDocument()
      expect(screen.getByText(/۹۰٬۰۰۰/)).toBeInTheDocument()
      expect(screen.getByText(/۱۵۰٬۰۰۰/)).toBeInTheDocument()
      /* Best-variant badge is labelled «تا». */
      expect(screen.getAllByText('تا')).toHaveLength(2)
      expect(screen.getByText(/۵۰٪/)).toBeInTheDocument()
      expect(screen.getByText('برخی تنوع‌ها ناموجود')).toBeInTheDocument()
   })

   it('sends variant products to the PDP instead of quick-adding a default', () => {
      render(<ProductCard product={variantProduct} />)
      const choose = screen.getByRole('link', {
         name: 'انتخاب تنوع جوراب نخی ساق‌دار',
      })
      expect(choose).toHaveAttribute('href', expect.stringContaining('sock-1'))
      expect(
         screen.queryByRole('button', { name: /افزودن .* به سبد خرید/ })
      ).not.toBeInTheDocument()
   })

   it('quick-adds variant-less products directly into the guest cart', async () => {
      const user = userEvent.setup()
      globalThis.localStorage.clear()
      render(
         <ProductCard
            product={{
               ...variantProduct,
               id: 'plain-1',
               title: 'جوراب ساده',
               variantSummary: undefined,
               stock: 4,
            }}
         />
      )
      await user.click(
         screen.getByRole('button', { name: 'افزودن جوراب ساده به سبد خرید' })
      )
      /* The CTA morphs into the quantity stepper at ۱. */
      expect(await screen.findByText('۱')).toBeInTheDocument()
      const stored = JSON.parse(
         globalThis.localStorage.getItem('Cart') ?? '{"items":[]}'
      ) as { items: { productId: string; count: number }[] }
      expect(stored.items).toEqual([
         expect.objectContaining({ productId: 'plain-1', count: 1 }),
      ])
   })

   it('offers the PDP, not a buy action, when out of stock', () => {
      render(
         <ProductCard
            product={{ ...variantProduct, stock: 0, isAvailable: true }}
         />
      )
      expect(screen.getByText('ناموجود')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'مشاهده محصول' })
      ).toBeInTheDocument()
      expect(screen.queryByText(/۹۰٬۰۰۰/)).not.toBeInTheDocument()
   })
})

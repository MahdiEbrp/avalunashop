import { ProductSeoScore } from '@/app/admin/(dashboard)/products/[productId]/components/steps/product-seo-score'
import type { ProductFormValues } from '@/app/admin/(dashboard)/products/[productId]/components/wizard-schema'
import { render, screen } from '@testing-library/react'

const baseValues = {
   title: 'جوراب زنانه نخی طرح قلب',
   slug: 'women-cotton-socks-heart',
   seoTitle: 'خرید جوراب زنانه نخی طرح قلب با ارسال سریع',
   seoDescription: 'ا'.repeat(140),
   description: 'ب'.repeat(400),
   keywords: 'جوراب, زنانه, نخی',
   images: ['/1.jpg', '/2.jpg', '/3.jpg'],
   price: 99_000,
   discount: 0,
   stock: 12,
   categoryIds: ['cat-1'],
   brandId: 'brand-1',
   attributes: [
      { definitionId: 'a1', text: 'نخی' },
      { definitionId: 'a2', text: 'قلب' },
      { definitionId: 'a3', optionIds: ['o1'] },
   ],
} as ProductFormValues

describe('ProductSeoScore', () => {
   it('shows a perfect live score with no issues', () => {
      render(<ProductSeoScore values={baseValues} />)
      expect(screen.getByText('۱۰۰')).toBeInTheDocument()
      expect(screen.getByText('عالی')).toBeInTheDocument()
      expect(
         screen.getByText('همه چک‌های سئو سالم‌اند. 🎉')
      ).toBeInTheDocument()
   })

   it('updates from form state: missing meta description drops the score', () => {
      const { rerender } = render(<ProductSeoScore values={baseValues} />)
      rerender(
         <ProductSeoScore values={{ ...baseValues, seoDescription: '' }} />
      )
      expect(screen.getByText('۸۰')).toBeInTheDocument()
      expect(screen.getByText('توضیحات متا')).toBeInTheDocument()
   })

   it('counts variant stock toward the offer check', () => {
      render(
         <ProductSeoScore
            values={{
               ...baseValues,
               stock: 0,
               variants: [{ values: ['قرمز'], stock: 5 }],
            }}
         />
      )
      expect(screen.getByText('۱۰۰')).toBeInTheDocument()
   })
})

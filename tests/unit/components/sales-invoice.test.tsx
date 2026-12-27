import { SalesInvoiceSheet } from '@/components/invoice/sales-invoice'
import { buildSalesInvoice } from '@/lib/invoice'
import { render, screen } from '@testing-library/react'

const invoice = buildSalesInvoice(
   {
      number: 42,
      createdAt: new Date('2026-12-28T00:30:00Z'),
      items: [
         {
            title: 'جوراب آزمایشی',
            variantTitle: 'مشکی / L',
            count: 2,
            price: 100_000,
            discount: 10_000,
         },
      ],
      discount: 0,
      shipping: 0,
      tax: 27_000,
      taxRateSnapshot: 0.15,
      payable: 207_000,
      isPaid: false,
      paymentMethodName: 'پرداخت در محل',
      shippingMethodName: 'پس‌کرایه',
   },
   {
      name: 'آوالونا شاپ',
      economicCode: '411111111111',
      nationalId: '10100000000',
      registrationNumber: '12345',
      address: 'رشت، خیابان آزمایشی',
      postalCode: '1234567890',
      phone: '01312345678',
   },
   {
      name: 'خریدار آزمایشی',
      economicCode: null,
      nationalId: null,
      address: 'تهران، خیابان آزمایشی',
      postalCode: '1234567890',
      phone: '09120000000',
   }
)

describe('SalesInvoiceSheet — فاکتور فروش', () => {
   it('prints the official header, parties, Jalali date and serial', () => {
      render(<SalesInvoiceSheet invoice={invoice} />)
      expect(
         screen.getByRole('heading', { name: 'فاکتور فروش' })
      ).toBeInTheDocument()
      expect(screen.getByText('مشخصات فروشنده')).toBeInTheDocument()
      expect(screen.getByText('مشخصات خریدار')).toBeInTheDocument()
      expect(screen.getByText('۴۲')).toBeInTheDocument()
      /* 2026-12-28 in Tehran is 1405/10/07 Jalali. */
      expect(screen.getByText('۱۴۰۵/۱۰/۰۷')).toBeInTheDocument()
      expect(screen.getByText('411111111111')).toBeInTheDocument()
   })

   it('shows the line table with discount and 15% VAT columns', () => {
      render(<SalesInvoiceSheet invoice={invoice} />)
      for (const heading of [
         'ردیف',
         'شرح کالا / خدمات',
         'تعداد',
         'واحد',
         'مبلغ واحد (تومان)',
         'مبلغ کل (تومان)',
         'تخفیف (تومان)',
         'مالیات بر ارزش افزوده (تومان)',
         'جمع (تومان)',
      ]) {
         expect(
            screen.getByRole('columnheader', { name: heading })
         ).toBeInTheDocument()
      }
      expect(screen.getByText('جوراب آزمایشی')).toBeInTheDocument()
      expect(
         screen.getByText('مالیات بر ارزش افزوده (۱۵٪)')
      ).toBeInTheDocument()
   })

   it('spells the payable in words and notes COD + پس‌کرایه', () => {
      render(<SalesInvoiceSheet invoice={invoice} />)
      expect(screen.getByText('دویست و هفت هزار تومان')).toBeInTheDocument()
      expect(
         screen.getByText(/پرداخت در محل: مبلغ این فاکتور هنگام تحویل/)
      ).toBeInTheDocument()
      expect(screen.getByText(/پس‌کرایه — هزینه ارسال/)).toBeInTheDocument()
      expect(screen.getByText('مهر و امضای فروشنده')).toBeInTheDocument()
      expect(screen.getByText('امضای خریدار')).toBeInTheDocument()
   })
})

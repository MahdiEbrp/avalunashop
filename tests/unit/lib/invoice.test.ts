import {
   EMPTY_INVOICE_SELLER,
   allocateByWeight,
   buildSalesInvoice,
   invoiceSellerInputSchema,
} from '@/lib/invoice'

const buyer = {
   name: 'خریدار آزمایشی',
   economicCode: null,
   nationalId: null,
   address: 'تهران، خیابان آزمایشی',
   postalCode: '1234567890',
   phone: '09120000000',
}

describe('allocateByWeight', () => {
   it('sums back to the total exactly, largest remainder first', () => {
      expect(allocateByWeight(100, [1, 1, 1])).toEqual([34, 33, 33])
      expect(allocateByWeight(10, [3, 1])).toEqual([8, 2])
      expect(allocateByWeight(7, [0, 5, 0])).toEqual([0, 7, 0])
   })

   it('never loses a positive total', () => {
      expect(allocateByWeight(0, [5, 5])).toEqual([0, 0])
      expect(allocateByWeight(50, [0, 0])).toEqual([50, 0])
      expect(allocateByWeight(50, [])).toEqual([])
   })
})

describe('buildSalesInvoice', () => {
   it('spreads coupon and 15% VAT over the lines and reconciles to payable', () => {
      /* Gross 300,000; product discount 30,000; coupon 27,000; taxable
         243,000; VAT 15% = 36,450; shipping 45,000; payable 324,450. */
      const invoice = buildSalesInvoice(
         {
            number: 42,
            createdAt: new Date('2026-12-28T00:00:00Z'),
            items: [
               {
                  title: 'جوراب الف',
                  variantTitle: 'مشکی / L',
                  count: 2,
                  price: 100_000,
                  discount: 10_000,
               },
               {
                  title: 'جوراب ب',
                  variantTitle: null,
                  count: 1,
                  price: 100_000,
                  discount: 10_000,
               },
            ],
            discount: 27_000,
            shipping: 45_000,
            tax: 36_450,
            taxRateSnapshot: 0.15,
            payable: 324_450,
            isPaid: true,
            paymentMethodName: null,
            shippingMethodName: 'پست پیشتاز',
         },
         { ...EMPTY_INVOICE_SELLER, name: 'آوالونا شاپ' },
         buyer
      )

      expect(invoice.taxPercent).toBe(15)
      expect(invoice.itemsTotal).toBe(300_000)
      expect(invoice.discountTotal).toBe(57_000)
      expect(invoice.taxableTotal).toBe(243_000)
      expect(invoice.lines[0]).toMatchObject({
         gross: 200_000,
         discount: 20_000 + 18_000,
         tax: 24_300,
         total: 186_300,
      })
      expect(invoice.lines[1]).toMatchObject({
         gross: 100_000,
         discount: 10_000 + 9000,
         tax: 12_150,
         total: 93_150,
      })
      const linesTotal = invoice.lines.reduce(
         (sum, line) => sum + line.total,
         0
      )
      expect(linesTotal + invoice.shipping).toBe(invoice.payable)
      expect(invoice.shippingOnDelivery).toBe(false)
      expect(invoice.cashOnDelivery).toBe(false)
   })

   it('marks پس‌کرایه and پرداخت در محل for a COD order', () => {
      const invoice = buildSalesInvoice(
         {
            number: 7,
            createdAt: new Date('2026-12-28T00:00:00Z'),
            items: [
               {
                  title: 'جوراب',
                  variantTitle: null,
                  count: 1,
                  price: 100_000,
                  discount: 0,
               },
            ],
            discount: 0,
            shipping: 0,
            tax: 15_000,
            taxRateSnapshot: 0.15,
            payable: 115_000,
            isPaid: false,
            paymentMethodName: 'پرداخت در محل',
            shippingMethodName: 'پس‌کرایه',
         },
         EMPTY_INVOICE_SELLER,
         buyer
      )
      expect(invoice.shippingOnDelivery).toBe(true)
      expect(invoice.cashOnDelivery).toBe(true)
      expect(invoice.lines[0].total).toBe(115_000)
   })

   it('keeps the percent unknown on a legacy order without a snapshot', () => {
      const invoice = buildSalesInvoice(
         {
            number: 1,
            createdAt: new Date('2025-01-01T00:00:00Z'),
            items: [],
            discount: 0,
            shipping: 0,
            tax: 0,
            taxRateSnapshot: null,
            payable: 0,
            isPaid: false,
            paymentMethodName: null,
            shippingMethodName: null,
         },
         EMPTY_INVOICE_SELLER,
         buyer
      )
      expect(invoice.taxPercent).toBeNull()
      expect(invoice.lines).toEqual([])
   })
})

describe('invoiceSellerInputSchema', () => {
   const valid = {
      name: 'شرکت آزمایشی',
      economicCode: '411111111111',
      nationalId: '10100000000',
      registrationNumber: '12345',
      address: 'رشت، خیابان آزمایشی',
      postalCode: '1234567890',
      phone: '01312345678',
   }

   it('accepts a complete legal identity and normalises Persian digits', () => {
      const parsed = invoiceSellerInputSchema.parse({
         ...valid,
         economicCode: '۴۱۱۱۱۱۱۱۱۱۱۱',
         postalCode: '۱۲۳۴۵-۶۷۸۹۰',
      })
      expect(parsed.economicCode).toBe('411111111111')
      expect(parsed.postalCode).toBe('1234567890')
   })

   it('accepts an all-empty seller (the form is optional)', () => {
      expect(
         invoiceSellerInputSchema.parse({
            name: '',
            economicCode: '',
            nationalId: '',
            registrationNumber: '',
            address: '',
            postalCode: '',
            phone: '',
         })
      ).toMatchObject({ name: '' })
   })

   it('rejects non-digit codes, a short postal code and a bad phone', () => {
      expect(() =>
         invoiceSellerInputSchema.parse({ ...valid, economicCode: 'abc' })
      ).toThrow()
      expect(() =>
         invoiceSellerInputSchema.parse({ ...valid, postalCode: '12345' })
      ).toThrow()
      expect(() =>
         invoiceSellerInputSchema.parse({ ...valid, phone: '12' })
      ).toThrow()
   })
})

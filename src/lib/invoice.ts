import { toLatinDigits } from '@/lib/digits'
import { z } from 'zod'

/**
 * The official Iranian sales invoice («فاکتور فروش») as data.
 *
 * Pure: the order snapshot in, the invoice lines and totals out. The admin
 * page, the customer page and the tests all read this shape, so the printed
 * document cannot drift between the two surfaces.
 *
 * Money is integer Toman everywhere, exactly as stored. The two amounts the
 * order only keeps as totals — the coupon discount and the VAT — are spread
 * over the lines by weight with the largest-remainder method, so the line
 * column sums back to the stored total to the Toman instead of a rounded
 * approximation of it.
 */

/** Seller legal identity, as printed in «مشخصات فروشنده». */
export const invoiceSellerSchema = z.object({
   /** نام شخص حقیقی یا حقوقی فروشنده. */
   name: z.string().trim().max(160).default(''),
   /** کد اقتصادی. */
   economicCode: z.string().trim().max(32).default(''),
   /** شناسه ملی (اشخاص حقوقی). */
   nationalId: z.string().trim().max(32).default(''),
   /** شماره ثبت. */
   registrationNumber: z.string().trim().max(32).default(''),
   /** نشانی کامل. */
   address: z.string().trim().max(500).default(''),
   /** کد پستی ده‌رقمی. */
   postalCode: z.string().trim().max(16).default(''),
   /** تلفن تماس. */
   phone: z.string().trim().max(32).default(''),
})

export type InvoiceSeller = z.infer<typeof invoiceSellerSchema>

export const EMPTY_INVOICE_SELLER: InvoiceSeller = {
   name: '',
   economicCode: '',
   nationalId: '',
   registrationNumber: '',
   address: '',
   postalCode: '',
   phone: '',
}

/**
 * What the settings form may save. Every field is optional — a shop that has
 * not registered a company yet still prints an invoice — but a value that is
 * present must have the shape the tax form expects: digits only for the
 * codes (Persian digits are normalised, not rejected), a ten-digit postal
 * code, and a dialable phone.
 */
const digitsField = (max: number) =>
   z
      .string()
      .trim()
      .max(max)
      .transform((value) => toLatinDigits(value).replaceAll(/[\s-]/g, ''))
      .refine((value) => value === '' || /^\d+$/.test(value), 'DIGITS_ONLY')

export const invoiceSellerInputSchema = z.object({
   name: z.string().trim().max(160),
   economicCode: digitsField(32),
   nationalId: digitsField(32),
   registrationNumber: digitsField(32),
   address: z.string().trim().max(500),
   postalCode: digitsField(16).refine(
      (value) => value === '' || value.length === 10,
      'POSTAL_CODE_10'
   ),
   phone: z
      .string()
      .trim()
      .max(32)
      .transform((value) => toLatinDigits(value).replaceAll(/[\s-]/g, ''))
      .refine(
         (value) => value === '' || /^\+?\d{8,15}$/.test(value),
         'PHONE_SHAPE'
      ),
})

export interface InvoiceBuyer {
   name: string
   /** کد اقتصادی / شناسه ملی / کد ملی — only when the shop holds one. */
   economicCode: string | null
   nationalId: string | null
   address: string
   postalCode: string
   phone: string
}

export interface InvoiceLineInput {
   title: string
   variantTitle: string | null
   count: number
   /** Unit price before the product discount, Toman. */
   price: number
   /** Per-unit product discount, Toman. */
   discount: number
}

export interface InvoiceOrderInput {
   /** شماره سریال فاکتور — the order number. */
   number: number
   createdAt: Date
   items: InvoiceLineInput[]
   /** Coupon/order discount total, Toman (product discounts excluded). */
   discount: number
   shipping: number
   tax: number
   /** Fraction snapshot from checkout (0.15 = ۱۵٪); null on legacy orders. */
   taxRateSnapshot: number | null
   payable: number
   isPaid: boolean
   /** «پرداخت در محل» when the order is cash on delivery. */
   paymentMethodName: string | null
   shippingMethodName: string | null
}

export interface InvoiceLine {
   title: string
   variantTitle: string | null
   count: number
   unitPrice: number
   /** count × unitPrice, before any discount. */
   gross: number
   /** Product discount plus this line's share of the coupon, Toman. */
   discount: number
   /** This line's share of the order VAT, Toman. */
   tax: number
   /** gross − discount + tax. */
   total: number
}

export interface SalesInvoice {
   number: number
   createdAt: Date
   seller: InvoiceSeller
   buyer: InvoiceBuyer
   lines: InvoiceLine[]
   /** Sum of line gross amounts. */
   itemsTotal: number
   /** Sum of every discount (product + coupon). */
   discountTotal: number
   /** itemsTotal − discountTotal: the amount VAT was charged on. */
   taxableTotal: number
   taxTotal: number
   /** The percent printed beside «مالیات بر ارزش افزوده», when known. */
   taxPercent: number | null
   shipping: number
   /** پس‌کرایه: shipping is 0 on the invoice and paid on delivery. */
   shippingOnDelivery: boolean
   shippingMethodName: string | null
   payable: number
   isPaid: boolean
   cashOnDelivery: boolean
}

/**
 * Spread `total` over `weights` in whole Toman, largest remainder first, so
 * the shares sum to `total` exactly. A zero total or all-zero weights give
 * all-zero shares; a positive total over zero weights lands on the first
 * line rather than vanishing from the document.
 */
export function allocateByWeight(total: number, weights: number[]): number[] {
   const shares = weights.map(() => 0)
   if (total <= 0 || weights.length === 0) return shares
   const weightSum = weights.reduce(
      (sum, weight) => sum + Math.max(0, weight),
      0
   )
   if (weightSum <= 0) {
      shares[0] = total
      return shares
   }
   const remainders = weights.map((weight, index) => {
      const exact = (total * Math.max(0, weight)) / weightSum
      shares[index] = Math.floor(exact)
      return { index, fraction: exact - Math.floor(exact) }
   })
   let leftover = total - shares.reduce((sum, share) => sum + share, 0)
   remainders.sort((a, b) => b.fraction - a.fraction)
   for (const { index } of remainders) {
      if (leftover <= 0) break
      shares[index] += 1
      leftover -= 1
   }
   return shares
}

export function buildSalesInvoice(
   order: InvoiceOrderInput,
   seller: InvoiceSeller,
   buyer: InvoiceBuyer
): SalesInvoice {
   const gross = order.items.map((item) => item.price * item.count)
   const productDiscount = order.items.map((item) => item.discount * item.count)
   const afterProductDiscount = gross.map(
      (value, index) => value - productDiscount[index]
   )
   const couponShares = allocateByWeight(order.discount, afterProductDiscount)
   const taxablePerLine = afterProductDiscount.map(
      (value, index) => value - couponShares[index]
   )
   const taxShares = allocateByWeight(order.tax, taxablePerLine)

   const lines: InvoiceLine[] = order.items.map((item, index) => {
      const discount = productDiscount[index] + couponShares[index]
      return {
         title: item.title,
         variantTitle: item.variantTitle,
         count: item.count,
         unitPrice: item.price,
         gross: gross[index],
         discount,
         tax: taxShares[index],
         total: gross[index] - discount + taxShares[index],
      }
   })

   const itemsTotal = gross.reduce((sum, value) => sum + value, 0)
   const discountTotal = lines.reduce((sum, line) => sum + line.discount, 0)

   return {
      number: order.number,
      createdAt: order.createdAt,
      seller,
      buyer,
      lines,
      itemsTotal,
      discountTotal,
      taxableTotal: itemsTotal - discountTotal,
      taxTotal: order.tax,
      taxPercent:
         order.taxRateSnapshot === null
            ? null
            : Math.round(order.taxRateSnapshot * 100),
      shipping: order.shipping,
      shippingOnDelivery: order.shipping === 0,
      shippingMethodName: order.shippingMethodName,
      payable: order.payable,
      isPaid: order.isPaid,
      cashOnDelivery: order.paymentMethodName === 'پرداخت در محل',
   }
}

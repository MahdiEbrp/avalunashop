import { readAddressSnapshot } from '@/lib/address-snapshot'
import { formatAddressLine } from '@/lib/format-address'
import {
   type InvoiceBuyer,
   type SalesInvoice,
   buildSalesInvoice,
} from '@/lib/invoice'
import { readInvoiceSeller } from '@/lib/invoice-seller'
import prisma from '@/lib/prisma'

/**
 * Loading an order as a printable sales invoice.
 *
 * Two doors, one document: the admin door is guarded by the page's
 * `orders:read` permission before it calls here, and the customer door
 * scopes the query to the signed-in owner, so another customer's order id
 * is simply not found — the same rule the address editor follows.
 */

const invoiceSelect = {
   number: true,
   createdAt: true,
   discount: true,
   shipping: true,
   tax: true,
   taxRateSnapshot: true,
   payable: true,
   isPaid: true,
   paymentMethodName: true,
   shippingMethodName: true,
   shippingAddressSnapshot: true,
   address: {
      select: {
         province: true,
         city: true,
         address: true,
         postalCode: true,
         phone: true,
      },
   },
   user: { select: { name: true, phone: true } },
   orderItems: {
      select: {
         count: true,
         price: true,
         discount: true,
         variantTitle: true,
         product: { select: { title: true } },
      },
   },
} as const

interface InvoiceOrderRow {
   number: number
   createdAt: Date
   discount: number
   shipping: number
   tax: number
   taxRateSnapshot: number | null
   payable: number
   isPaid: boolean
   paymentMethodName: string | null
   shippingMethodName: string | null
   shippingAddressSnapshot: unknown
   address: {
      province: string | null
      city: string
      address: string
      postalCode: string
      phone: string
   } | null
   user: { name: string | null; phone: string | null }
   orderItems: {
      count: number
      price: number
      discount: number
      variantTitle: string | null
      product: { title: string }
   }[]
}

function buyerOf(order: InvoiceOrderRow): InvoiceBuyer {
   const snapshot = readAddressSnapshot(order.shippingAddressSnapshot)
   const address = snapshot ?? order.address
   return {
      name: order.user.name ?? '',
      /* The shop holds no کد ملی / شناسه ملی for customers today; the
         invoice prints the field empty rather than inventing one. */
      economicCode: null,
      nationalId: null,
      address: address ? formatAddressLine(address) : '',
      postalCode: address?.postalCode ?? '',
      phone: address?.phone ?? order.user.phone ?? '',
   }
}

async function toInvoice(
   order: InvoiceOrderRow | null
): Promise<SalesInvoice | null> {
   if (!order) return null
   const seller = await readInvoiceSeller()
   return buildSalesInvoice(
      {
         number: order.number,
         createdAt: order.createdAt,
         items: order.orderItems.map((item) => ({
            title: item.product.title,
            variantTitle: item.variantTitle,
            count: item.count,
            price: item.price,
            discount: item.discount,
         })),
         discount: order.discount,
         shipping: order.shipping,
         tax: order.tax,
         taxRateSnapshot: order.taxRateSnapshot,
         payable: order.payable,
         isPaid: order.isPaid,
         paymentMethodName: order.paymentMethodName,
         shippingMethodName: order.shippingMethodName,
      },
      seller,
      buyerOf(order)
   )
}

/** Any order, for staff holding `orders:read` (checked by the page). */
export async function loadAdminInvoice(
   orderId: string
): Promise<SalesInvoice | null> {
   const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: invoiceSelect,
   })
   return toInvoice(order)
}

/** The signed-in customer's own order only. */
export async function loadCustomerInvoice(
   orderId: string,
   userId: string
): Promise<SalesInvoice | null> {
   const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      select: invoiceSelect,
   })
   return toInvoice(order)
}

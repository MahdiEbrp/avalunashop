import { readSetting } from '@/lib/app-secrets'
import {
   EMPTY_INVOICE_SELLER,
   type InvoiceSeller,
   invoiceSellerSchema,
} from '@/lib/invoice'
import prisma from '@/lib/prisma'

/**
 * Where the seller's legal identity lives: one JSON `AppSetting` row, the
 * same mechanism the category menu and home shortcuts use, so printing an
 * invoice needs no schema change and the value is edited from
 * `/admin/settings/invoice` like every other store setting.
 */
export const INVOICE_SELLER_KEY = 'invoice-seller-info'

const SETTING_LABEL = 'مشخصات حقوقی فروشنده (فاکتور فروش)'

/**
 * The stored seller, with the store name as the fallback identity: a shop
 * that has not filled the legal form in yet still prints «آوالونا شاپ» (or
 * whatever `store-name` says) instead of a blank seller box. A corrupt row
 * reads as empty rather than failing the invoice page.
 */
export async function readInvoiceSeller(): Promise<InvoiceSeller> {
   const [row, storeName] = await Promise.all([
      prisma.appSetting.findUnique({
         where: { key: INVOICE_SELLER_KEY },
         select: { value: true, kind: true, isActive: true },
      }),
      readSetting('store-name'),
   ])
   let seller = EMPTY_INVOICE_SELLER
   if (row?.isActive && row.kind === 'Setting' && row.value) {
      try {
         const parsed = invoiceSellerSchema.safeParse(JSON.parse(row.value))
         if (parsed.success) seller = parsed.data
      } catch {
         seller = EMPTY_INVOICE_SELLER
      }
   }
   return {
      ...seller,
      name: seller.name || storeName || EMPTY_INVOICE_SELLER.name,
   }
}

export async function saveInvoiceSeller(
   seller: InvoiceSeller,
   actorId: string
): Promise<void> {
   const data = {
      value: JSON.stringify(seller),
      kind: 'Setting' as const,
      group: 'store',
      label: SETTING_LABEL,
      isActive: true,
      isSystem: true,
      valueUpdatedAt: new Date(),
      updatedBy: actorId,
   }
   await prisma.appSetting.upsert({
      where: { key: INVOICE_SELLER_KEY },
      create: { key: INVOICE_SELLER_KEY, ...data },
      update: data,
   })
}

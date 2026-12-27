import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { invoiceSellerInputSchema } from '@/lib/invoice'
import { readInvoiceSeller, saveInvoiceSeller } from '@/lib/invoice-seller'
import { isPrimaryAdministrator } from '@/lib/permissions'
import { adminActor, forbidden } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const INVALID_INPUT = 'INVALID_INVOICE_SELLER' as const
const READ_FAILED = 'INVOICE_SELLER_READ_FAILED' as const
const SAVE_FAILED = 'INVOICE_SELLER_SAVE_FAILED' as const

/**
 * The seller's legal identity for «فاکتور فروش».
 *
 * Owner only, like the other `/api/admin/settings/*` screens: this is the
 * name and tax identity printed on a legal document, and `settings` is the
 * section withheld from every other administrator.
 */
async function ownerActor(req: Request) {
   const actor = await adminActor(req)
   return actor !== null && isPrimaryAdministrator(actor.roles) ? actor : null
}

export async function GET(req: Request) {
   if (!(await ownerActor(req))) return forbidden()
   try {
      return NextResponse.json(
         { seller: await readInvoiceSeller() },
         { headers: { 'cache-control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_INVOICE_SELLER_GET]', error)
      return NextResponse.json({ message: READ_FAILED }, { status: 500 })
   }
}

async function PUTImpl(req: Request) {
   const actor = await ownerActor(req)
   if (!actor) return forbidden()
   try {
      const seller = invoiceSellerInputSchema.parse(await req.json())
      await saveInvoiceSeller(seller, actor.id)
      return NextResponse.json({ saved: true, seller })
   } catch (error) {
      if (error instanceof SyntaxError) {
         return NextResponse.json({ message: INVALID_INPUT }, { status: 400 })
      }
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_INPUT, issues: error.issues },
            { status: 400 }
         )
      }
      console.error('[ADMIN_INVOICE_SELLER_PUT]', error)
      return NextResponse.json({ message: SAVE_FAILED }, { status: 500 })
   }
}

export const PUT = withBrowserMutationReceipt(PUTImpl)

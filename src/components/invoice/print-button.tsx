'use client'

import { Button } from '@/components/ui/button'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PrinterIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

/** Opens the browser print dialog; «ذخیره به‌صورت PDF» there is the PDF. */
export function InvoicePrintButton() {
   const t = useTranslations(MESSAGE_NAMESPACE.invoice)
   return (
      <Button
         type="button"
         onClick={() => {
            globalThis.print()
         }}
      >
         <PrinterIcon className="size-4" aria-hidden />
         {t('printAction')}
      </Button>
   )
}

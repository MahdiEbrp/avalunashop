import { Button } from '@/components/admin/ui/button'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { CompassIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

/**
 * Admin 404 for `notFound()` thrown inside the panel (a deleted row, a
 * section the actor may not see). It renders inside the dashboard shell —
 * sidebar and all — instead of bubbling up to the storefront 404, which
 * would drop an operator into the shop with no way back to their work.
 */
export default function AdminNotFound() {
   const t = useTranslations(MESSAGE_NAMESPACE.notFound)

   return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
         <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <CompassIcon className="h-8 w-8" aria-hidden />
         </div>
         <p className="text-sm font-bold text-muted-foreground">{t('code')}</p>
         <h1 className="text-2xl font-semibold tracking-normal">
            {t('adminTitle')}
         </h1>
         <p className="max-w-md text-sm leading-7 text-muted-foreground">
            {t('adminDescription')}
         </p>
         <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button asChild className="h-11">
               <Link href="/admin">{t('dashboard')}</Link>
            </Button>
            <Button asChild variant="outline" className="h-11">
               <Link href="/">{t('viewStorefront')}</Link>
            </Button>
         </div>
      </div>
   )
}

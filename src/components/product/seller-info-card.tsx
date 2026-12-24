import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import {
   CircleHelpIcon,
   FileTextIcon,
   RotateCcwIcon,
   TruckIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

/**
 * The single seller (this store) as buyers see it on the PDP: identity +
 * policy links. These explain conditions without inventing guarantees.
 */
export function SellerInfoCard({
   sellerName,
   yearsActive,
   policies,
   sellerLabel,
   className,
}: Readonly<{
   sellerName: string
   yearsActive?: number
   policies: readonly { label: string; href: string }[]
   sellerLabel: string
   className?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.sellerInfo)
   const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
      useGrouping: false,
   })
   const icons = [FileTextIcon, RotateCcwIcon, TruckIcon, CircleHelpIcon]

   return (
      <section
         aria-label={sellerLabel}
         className={cn(
            'rounded-2xl border border-border bg-card p-4',
            className
         )}
      >
         <div className="flex items-center gap-3 border-b border-border pb-3">
            <span
               aria-hidden="true"
               className="flex h-11 w-11 items-center justify-center rounded-xl bg-digikala-soft text-lg font-black text-digikala"
            >
               {sellerName.trim().slice(0, 1) || t('initial')}
            </span>
            <span className="min-w-0">
               <span className="block text-2xs text-muted-foreground">
                  {t('seller')}
               </span>
               <span className="block truncate text-sm font-bold text-foreground">
                  {sellerName}
               </span>
            </span>
            {yearsActive && yearsActive > 0 ? (
               <span className="ms-auto rounded-md bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground">
                  {t('yearsActive', { years: faDigits.format(yearsActive) })}
               </span>
            ) : null}
         </div>
         <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {policies.slice(0, icons.length).map((policy, index) => {
               const Icon = icons[index]
               return (
                  <li
                     key={policy.href}
                     className="flex items-center gap-1.5 text-2xs leading-5 text-foreground"
                  >
                     <Icon
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                     />
                     <Link
                        href={policy.href}
                        className="underline-offset-4 hover:underline"
                     >
                        {policy.label}
                     </Link>
                  </li>
               )
            })}
         </ul>
      </section>
   )
}

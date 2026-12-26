import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import {
   BadgeCheckIcon,
   ChevronLeftIcon,
   type LucideIcon,
   RotateCcwIcon,
   ShieldCheckIcon,
   TruckIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

/** One admin-configured trust mark (`content.trust`), as rendered in the footer. */
export interface TrustMark {
   id: string
   label: string
   href: string
   image: string
}

interface Benefit {
   labelKey:
      'trustOriginality' | 'trustReturns' | 'trustShipping' | 'trustPayment'
   href: string
   icon: LucideIcon
}

/*
 * The four standing promises, each linking to the policy page that backs it
 * (returns copy carries the ۷-day window; shipping/terms/faq carry the rest)
 * so the strip never claims more than the shop's own pages say. Copy reuses
 * the footer's trust labels — one wording for the same promise everywhere.
 */
const BENEFITS: Benefit[] = [
   {
      labelKey: 'trustOriginality',
      href: '/terms',
      icon: BadgeCheckIcon,
   },
   {
      labelKey: 'trustReturns',
      href: '/returns',
      icon: RotateCcwIcon,
   },
   {
      labelKey: 'trustShipping',
      href: '/shipping',
      icon: TruckIcon,
   },
   {
      labelKey: 'trustPayment',
      href: '/faq',
      icon: ShieldCheckIcon,
   },
]

/**
 * Trust/benefits strip under the hero: the four policy promises as one
 * hairline-divided panel, plus the admin-configured trust marks when the
 * panel has any. Rendered inside the hero section node, so the admin's
 * homepage ordering/visibility for the hero governs this strip too.
 */
export function TrustBenefits({
   marks = [],
   className,
}: Readonly<{
   marks?: TrustMark[]
   className?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.home)
   const footerT = useTranslations(MESSAGE_NAMESPACE.footer)
   return (
      <section aria-label={t('trustLabel')} className={className}>
         <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border shadow-card lg:grid-cols-4">
            {BENEFITS.map((benefit) => (
               <li key={benefit.href} className="bg-card">
                  <Link
                     href={benefit.href}
                     className="group flex h-full items-center justify-center gap-2.5 px-3 py-3.5 text-center transition-colors hover:bg-digikala-soft md:gap-3 md:px-4 md:py-4"
                  >
                     <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-digikala-soft text-brand-foreground transition group-hover:bg-card motion-safe:group-hover:-translate-y-0.5"
                     >
                        <benefit.icon className="h-5 w-5" />
                     </span>
                     <span className="min-w-0 text-xs font-bold leading-5 text-foreground md:text-sm">
                        {footerT(benefit.labelKey)}
                     </span>
                     <ChevronLeftIcon
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-digikala"
                     />
                  </Link>
               </li>
            ))}
         </ul>
         {marks.length > 0 ? (
            <ul className="mt-3 flex flex-wrap items-center justify-center gap-3">
               {marks.map((mark) => {
                  const external = !mark.href.startsWith('/')
                  return (
                     <li key={mark.id}>
                        <Link
                           href={mark.href}
                           {...(external
                              ? {
                                   target: '_blank',
                                   rel: 'noopener noreferrer',
                                }
                              : {})}
                           className={cn(
                              'flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2 shadow-card transition',
                              'hover:border-digikala/40 hover:shadow-lift'
                           )}
                        >
                           <Image
                              src={mark.image}
                              alt=""
                              width={80}
                              height={80}
                              className="h-10 w-10 object-contain"
                           />
                           <span className="text-xs font-bold text-foreground">
                              {mark.label}
                           </span>
                        </Link>
                     </li>
                  )
               })}
            </ul>
         ) : null}
      </section>
   )
}

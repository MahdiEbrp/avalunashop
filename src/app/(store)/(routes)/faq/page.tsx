import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

const CONTRACT_FAQPAGE = 'faqPage' as const
const POLICY_SECTION_COUNT = 5

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.faqPage)
   return { title: t('title'), description: t('intro') }
}

export default async function FaqPage() {
   const t = await getTranslations(MESSAGE_NAMESPACE.faqPage)
   return (
      <PolicyPage
         namespace="faqPage"
         showUpdated={false}
         sections={await policySections(CONTRACT_FAQPAGE, POLICY_SECTION_COUNT)}
         extra={
            <nav aria-label={t('title')} className="flex flex-wrap gap-2">
               <Link
                  href="/shipping"
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
               >
                  {t('shippingLink')}
               </Link>
               <Link
                  href="/returns"
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
               >
                  {t('returnsLink')}
               </Link>
               <Link
                  href="/contact"
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
               >
                  {t('contactLink')}
               </Link>
               <Link
                  href="/profile/orders"
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
               >
                  {t('ordersLink')}
               </Link>
            </nav>
         }
      />
   )
}

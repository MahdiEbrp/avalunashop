import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

const CONTRACT_ABOUTPAGE = 'aboutPage' as const
const POLICY_SECTION_COUNT = 2

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.aboutPage)
   return { title: t('title'), description: t('intro') }
}

export default async function AboutPage() {
   const t = await getTranslations(MESSAGE_NAMESPACE.aboutPage)
   return (
      <PolicyPage
         namespace="aboutPage"
         showUpdated={false}
         sections={await policySections(
            CONTRACT_ABOUTPAGE,
            POLICY_SECTION_COUNT
         )}
         extra={
            <nav aria-label={t('title')} className="flex flex-wrap gap-2">
               <Link
                  href="/faq"
                  className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
               >
                  {t('guideLink')}
               </Link>
            </nav>
         }
      />
   )
}

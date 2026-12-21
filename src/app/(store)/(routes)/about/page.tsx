import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PolicyPage, policySections } from '@/components/native/policy-page'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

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
         sections={await policySections('aboutPage', 2)}
         extra={
            <nav aria-label={t('title')} className="flex flex-wrap gap-4">
               <Link href="/faq" className="text-primary hover:underline">
                  {t('guideLink')}
               </Link>
            </nav>
         }
      />
   )
}

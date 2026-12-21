import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ContactDetails } from '@/components/content/contact-details'
import { PolicyPage, policySections } from '@/components/native/policy-page'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.privacy)
   return { title: t('title'), description: t('intro') }
}

export default async function PrivacyPage() {
   return (
      <PolicyPage
         namespace="privacy"
         showUpdated={false}
         sections={await policySections('privacy', 2)}
         extra={<ContactDetails />}
      />
   )
}

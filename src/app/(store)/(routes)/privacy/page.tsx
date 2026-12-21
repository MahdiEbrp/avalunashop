import { ContactDetails } from '@/components/content/contact-details'
import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

const CONTRACT_PRIVACY = 'privacy' as const
const POLICY_SECTION_COUNT = 2

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.privacy)
   return { title: t('title'), description: t('intro') }
}

export default async function PrivacyPage() {
   return (
      <PolicyPage
         namespace="privacy"
         showUpdated={false}
         sections={await policySections(CONTRACT_PRIVACY, POLICY_SECTION_COUNT)}
         extra={<ContactDetails />}
      />
   )
}

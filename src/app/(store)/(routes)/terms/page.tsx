import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

const MESSAGE_NAMESPACE_TERMS = 'terms' as const
const POLICY_SECTION_COUNT = 7

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.terms)

   return { title: t('title'), description: t('intro') }
}

/** Terms of sale: who sells, what is promised, and the rules the customer accepts. */
export default async function TermsPage() {
   return (
      <PolicyPage
         namespace="terms"
         sections={await policySections(
            MESSAGE_NAMESPACE_TERMS,
            POLICY_SECTION_COUNT
         )}
      />
   )
}

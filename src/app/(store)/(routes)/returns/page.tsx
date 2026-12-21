import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

const CONTRACT_RETURNSPOLICY = 'returnsPolicy' as const
const POLICY_SECTION_COUNT = 6

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.returnsPolicy)

   return { title: t('title'), description: t('intro') }
}

/**
 * Returns and refunds.
 *
 * The refund itself is completed manually by an operator (outside the payment
 * gateway), which the customer-facing refund panel repeats in context; this page
 * is the citable policy.
 */
export default async function ReturnsPolicyPage() {
   return (
      <PolicyPage
         namespace="returnsPolicy"
         sections={await policySections(
            CONTRACT_RETURNSPOLICY,
            POLICY_SECTION_COUNT
         )}
      />
   )
}

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   PolicyPage,
   policySections,
} from '@/components/native/policy-page'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.terms)

   return { title: t('title'), description: t('intro') }
}

/** Terms of sale: who sells, what is promised, and the rules the customer accepts. */
export default async function TermsPage() {
   return (
      <PolicyPage namespace="terms" sections={await policySections('terms', 7)} />
   )
}

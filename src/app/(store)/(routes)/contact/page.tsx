import { ContactDetails } from '@/components/content/contact-details'
import { ContactInquiryForm } from '@/components/content/contact-inquiry-form'
import { PolicyPage, policySections } from '@/components/native/policy-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

const CONTRACT_CONTACTPAGE = 'contactPage' as const
const POLICY_SECTION_COUNT = 2

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.contactPage)

   return { title: t('title'), description: t('intro') }
}

/** Contact and support channels, plus the response-time expectation. */
export default async function ContactPage() {
   return (
      <PolicyPage
         namespace="contactPage"
         sections={await policySections(
            CONTRACT_CONTACTPAGE,
            POLICY_SECTION_COUNT
         )}
         extra={
            <>
               <div className="rounded-xl border border-border p-4">
                  <ContactDetails extended />
               </div>
               <ContactInquiryForm />
            </>
         }
      />
   )
}

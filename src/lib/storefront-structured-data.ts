import type { ContentDocument } from '@/lib/content-schema'

const CONTACT_POINT = 'ContactPoint' as const
const CUSTOMER_SUPPORT = 'customer support' as const
const HTTPS_SCHEMA_ORG = 'https://schema.org' as const
const ONLINE_STORE = 'OnlineStore' as const

export function storefrontStructuredData(
   document: ContentDocument,
   siteUrl: string,
   storeName: string
) {
   const { content } = document
   const contactPoint =
      content.contact.email || content.contact.phone
         ? [
              {
                 '@type': CONTACT_POINT,
                 contactType: CUSTOMER_SUPPORT,
                 ...(content.contact.email
                    ? { email: content.contact.email }
                    : {}),
                 ...(content.contact.phone
                    ? { telephone: content.contact.phone }
                    : {}),
              },
           ]
         : undefined
   return {
      '@context': HTTPS_SCHEMA_ORG,
      '@type': ONLINE_STORE,
      name: storeName,
      url: siteUrl,
      ...(content.socials.length > 0
         ? { sameAs: content.socials.map((item) => item.href) }
         : {}),
      ...(contactPoint ? { contactPoint } : {}),
   }
}

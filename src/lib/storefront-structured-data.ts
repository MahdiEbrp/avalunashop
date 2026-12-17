import type { ContentDocument } from '@/lib/content-schema'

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
                 '@type': 'ContactPoint',
                 contactType: 'customer support',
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
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      name: storeName,
      url: siteUrl,
      ...(content.socials.length > 0
         ? { sameAs: content.socials.map((item) => item.href) }
         : {}),
      ...(contactPoint ? { contactPoint } : {}),
   }
}

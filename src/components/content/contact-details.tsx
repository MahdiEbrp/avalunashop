'use client'
import { useTranslations } from 'next-intl'
import Image from 'next/image'

import { ContentIcon } from './content-icon'
import { useStorefrontContent } from './content-provider'

const CONTACT_NAMESPACE = 'contentContactDetails'
const MAILTO_SCHEME = 'mailto:'
const TEL_SCHEME = 'tel:'
const TRUST_IMAGE_SIZE = 80

export function ContactDetails({
   extended = false,
}: Readonly<{ extended?: boolean }>) {
   const t = useTranslations(CONTACT_NAMESPACE)
   const { content } = useStorefrontContent()
   const { email, phone, hours, address } = content.contact
   return (
      <section
         aria-label={t('section')}
         className="space-y-3 text-sm leading-7"
      >
         {!email && !phone && !hours && !address ? <p>{t('empty')}</p> : null}
         {email ? (
            <p>
               <strong>{t('email')}</strong>
               <a href={`${MAILTO_SCHEME}${email}`} dir="ltr">
                  {email}
               </a>
            </p>
         ) : null}
         {phone ? (
            <p>
               <strong>{t('phone')}</strong>
               <a href={`${TEL_SCHEME}${phone}`} dir="ltr">
                  {phone}
               </a>
            </p>
         ) : null}
         {hours ? (
            <p>
               <strong>{t('hours')}</strong>
               {hours}
            </p>
         ) : null}
         {address ? (
            <p>
               <strong>{t('address')}</strong>
               {address}
            </p>
         ) : null}
         {extended ? (
            <>
               <div className="flex flex-wrap gap-3">
                  {content.socials.map((item) => (
                     <a
                        key={item.id}
                        href={item.href}
                        rel="noopener noreferrer"
                        target="_blank"
                        className="inline-flex items-center gap-1"
                     >
                        <ContentIcon name={item.icon} />
                        {item.label}
                     </a>
                  ))}
               </div>
               <div className="flex flex-wrap gap-3">
                  {content.trust.map((item) => (
                     <a
                        key={item.id}
                        href={item.href}
                        rel="noopener noreferrer"
                        target="_blank"
                        aria-label={item.label}
                     >
                        <Image
                           src={item.image}
                           alt={item.label}
                           width={TRUST_IMAGE_SIZE}
                           height={TRUST_IMAGE_SIZE}
                           className="object-contain"
                        />
                     </a>
                  ))}
               </div>
            </>
         ) : null}
      </section>
   )
}

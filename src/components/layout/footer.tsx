'use client'

import { ContactDetails } from '@/components/content/contact-details'
import { ContentIcon } from '@/components/content/content-icon'
import { useStorefrontContent } from '@/components/content/content-provider'
import config from '@/config/site'
import { groupFooterLinks } from '@/lib/footer-groups'
import { STOREFRONT_MESSAGE_NAMESPACE } from '@/lib/storefront-constants'
import { getYear } from 'date-fns-jalali'
import { useTranslations } from 'next-intl'
import Image from 'next/image'

import { type FooterLinkGroup, FooterLinkGroups } from './footer-link-groups'
import { Logo } from './logo'
import { NewsletterForm } from './newsletter-form'

/**
 * Digikala-style footer: policy navigation, link columns (accordion on mobile),
 * newsletter and the social row. Server component; interactive islands are
 * client components.
 */
const PERSIAN_LOCALE = 'fa-IR' as const

export default function Footer() {
   const t = useTranslations(STOREFRONT_MESSAGE_NAMESPACE.footer)
   const { content } = useStorefrontContent()
   const groups: FooterLinkGroup[] = groupFooterLinks(content).map(
      (column) => ({
         id: column.id,
         title: column.title,
         links: column.links.map((item) => ({
            id: item.id,
            title: item.label,
            href: item.href,
            icon: item.icon,
         })),
      })
   )

   return (
      <footer className="mt-12 w-full border-t border-border bg-card" dir="rtl">
         {content.trust.length > 0 ? (
            <div className="border-b border-border">
               <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-center gap-4 px-4 py-5 lg:px-24">
                  {content.trust.map((mark) => (
                     <a
                        key={mark.id}
                        href={mark.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-xl"
                     >
                        <Image
                           src={mark.image}
                           alt={mark.label}
                           width={80}
                           height={80}
                           className="h-12 w-12 object-contain"
                        />
                        <span className="text-xs font-bold">{mark.label}</span>
                     </a>
                  ))}
               </div>
            </div>
         ) : null}

         {/* Links + newsletter */}
         <div className="mx-auto grid max-w-screen-2xl gap-6 px-4 py-8 md:grid-cols-12 lg:px-24 xl:px-32 2xl:px-48">
            <div className="md:col-span-3">
               <Logo />
               <p className="mt-3 max-w-xs text-2xs leading-6 text-muted-foreground">
                  {t('tagline')}
               </p>
               <ContactDetails />
               <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  {t('copyright', {
                     year: new Intl.NumberFormat(PERSIAN_LOCALE, {
                        useGrouping: false,
                     }).format(getYear(new Date())),
                     name: config.name,
                  })}
               </p>
            </div>
            <div className="md:col-span-6">
               <FooterLinkGroups groups={groups} />
            </div>
            <div className="md:col-span-3">
               <NewsletterForm />
            </div>
         </div>

         {content.socials.length > 0 ? (
            <div className="border-t border-border">
               <div className="mx-auto flex max-w-screen-2xl items-center justify-end gap-3 px-4 py-4 lg:px-24">
                  {content.socials.map((social) => (
                     <a
                        key={social.id}
                        href={social.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={social.label}
                        className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-muted-foreground transition hover:bg-secondary hover:text-digikala"
                     >
                        <ContentIcon name={social.icon} />
                        {social.label}
                     </a>
                  ))}
               </div>
            </div>
         ) : null}
      </footer>
   )
}

'use client'
import { cn } from '@/lib/utils'
import { ClockIcon, MailIcon, MapPinIcon, PhoneIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'

import { ContentIcon } from './content-icon'
import { useStorefrontContent } from './content-provider'

const CONTACT_NAMESPACE = 'contentContactDetails'
const MAILTO_SCHEME = 'mailto:'
const TEL_SCHEME = 'tel:'
const TRUST_IMAGE_SIZE = 80
const ROW_KEYS = {
   email: 'email',
   phone: 'phone',
   hours: 'hours',
   address: 'address',
} as const
const LTR = 'ltr' as const

export function ContactDetails({
   extended = false,
}: Readonly<{ extended?: boolean }>) {
   const t = useTranslations(CONTACT_NAMESPACE)
   const { content } = useStorefrontContent()
   const { email, phone, hours, address } = content.contact
   const rows = [
      email
         ? {
              key: ROW_KEYS.email,
              icon: MailIcon,
              label: t('email'),
              value: email,
              href: `${MAILTO_SCHEME}${email}`,
              ltr: true,
           }
         : null,
      phone
         ? {
              key: ROW_KEYS.phone,
              icon: PhoneIcon,
              label: t('phone'),
              value: phone,
              href: `${TEL_SCHEME}${phone}`,
              ltr: true,
           }
         : null,
      hours
         ? {
              key: ROW_KEYS.hours,
              icon: ClockIcon,
              label: t('hours'),
              value: hours,
              href: null,
              ltr: false,
           }
         : null,
      address
         ? {
              key: ROW_KEYS.address,
              icon: MapPinIcon,
              label: t('address'),
              value: address,
              href: null,
              ltr: false,
           }
         : null,
   ].filter((row) => row !== null)
   return (
      <section aria-label={t('section')} className="space-y-4">
         {rows.length === 0 ? (
            <p
               className={cn(
                  'text-sm leading-7',
                  extended && 'rounded-3xl bg-muted/50 p-6 text-base leading-8'
               )}
            >
               {t('empty')}
            </p>
         ) : null}
         <div
            className={cn(
               extended
                  ? 'grid gap-3 sm:grid-cols-2'
                  : 'space-y-2 text-sm leading-7'
            )}
         >
            {rows.map((row) => {
               const Icon = row.icon
               const value = row.href ? (
                  <a
                     href={row.href}
                     dir={row.ltr ? LTR : undefined}
                     className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                  >
                     {row.value}
                  </a>
               ) : (
                  <span className="font-medium">{row.value}</span>
               )
               if (!extended)
                  return (
                     <p key={row.key}>
                        <strong>{row.label}</strong>
                        {value}
                     </p>
                  )
               return (
                  <div
                     key={row.key}
                     className="flex items-start gap-3 rounded-3xl bg-card p-5 shadow-sm"
                  >
                     <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                     </span>
                     <span className="flex min-w-0 flex-col">
                        <span className="text-xs font-medium text-muted-foreground">
                           {row.label}
                        </span>
                        {value}
                     </span>
                  </div>
               )
            })}
         </div>
         {extended ? (
            <>
               <div className="flex flex-wrap gap-2">
                  {content.socials.map((item) => (
                     <a
                        key={item.id}
                        href={item.href}
                        rel="noopener noreferrer"
                        target="_blank"
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-foreground transition hover:bg-secondary"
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

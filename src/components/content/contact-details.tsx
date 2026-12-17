'use client'
import Image from 'next/image'

import { ContentIcon } from './content-icon'
import { useStorefrontContent } from './content-provider'

export function ContactDetails({
   extended = false,
}: Readonly<{ extended?: boolean }>) {
   const { content } = useStorefrontContent()
   const { email, phone, hours, address } = content.contact
   return (
      <section
         aria-label="اطلاعات تماس"
         className="space-y-3 text-sm leading-7"
      >
         {!email && !phone && !hours && !address ? (
            <p>
               اطلاعات تماس هنوز تأیید و ثبت نشده است. برای پشتیبانی از بخش تیکت
               حساب کاربری استفاده کنید.
            </p>
         ) : null}
         {email ? (
            <p>
               <strong>ایمیل: </strong>
               <a href={`mailto:${email}`} dir="ltr">
                  {email}
               </a>
            </p>
         ) : null}
         {phone ? (
            <p>
               <strong>تلفن: </strong>
               <a href={`tel:${phone}`} dir="ltr">
                  {phone}
               </a>
            </p>
         ) : null}
         {hours ? (
            <p>
               <strong>ساعات پاسخگویی: </strong>
               {hours}
            </p>
         ) : null}
         {address ? (
            <p>
               <strong>نشانی: </strong>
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
                           width={80}
                           height={80}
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

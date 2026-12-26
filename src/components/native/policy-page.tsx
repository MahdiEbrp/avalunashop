import { ContactDetails } from '@/components/content/contact-details'
import type { EditablePageId } from '@/lib/content-schema'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getStorefrontContent } from '@/lib/storefront-content'
import hardcodeMessages from '@/message/fa.json'
import { ChevronDownIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'

const SCRIPT_LESS_THAN_ESCAPE = String.raw`\u003c`
const STRING_SECTION_KEY_GROUP = 'faq' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const LAST_UPDATED = 'lastUpdated' as const
const FAQ_PAGE = 'faqPage' as const
const FAQPAGE = 'FAQPage' as const
const WEB_PAGE = 'WebPage' as const
const QUESTION = 'Question' as const
const ANSWER = 'Answer' as const
const VALUE_ = '<' as const
const CONTACT_PAGE = 'contactPage' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_native_policy_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/** A titled block of policy copy, already translated. */
export interface PolicySectionData {
   id?: string
   title: string
   body: string
   group?: string
}

export type PolicyNamespace =
   | 'terms'
   | 'shippingPolicy'
   | 'returnsPolicy'
   | 'contactPage'
   | 'aboutPage'
   | 'faqPage'
   | 'privacy'

const pageIdForNamespace: Record<PolicyNamespace, EditablePageId> = {
   terms: 'terms',
   shippingPolicy: 'shipping',
   returnsPolicy: 'returns',
   contactPage: 'contact',
   aboutPage: 'about',
   faqPage: 'faq',
   privacy: 'privacy',
}

function renderPolicySections(sections: PolicySectionData[], faq = false) {
   if (!faq)
      return sections.map((section, index) => {
         const formatSectionTitleIndexLine55 = () => {
            const formatted = `${section.title}-${index}` as const
            return formatted
         }
         return (
            <section
               key={section.id ?? formatSectionTitleIndexLine55()}
               className="space-y-3 rounded-3xl bg-card p-6 shadow-sm sm:p-8"
            >
               <h2 className="flex items-center gap-3 text-xl font-bold">
                  <span
                     aria-hidden="true"
                     className="h-6 w-1 shrink-0 rounded-full bg-primary"
                  />
                  {section.title}
               </h2>
               <p className="whitespace-pre-line text-base leading-9 text-muted-foreground">
                  {section.body}
               </p>
            </section>
         )
      })

   const groups = new Map<string, PolicySectionData[]>()
   for (const section of sections) {
      const group = section.group?.trim() ?? ''
      groups.set(group, [...(groups.get(group) ?? []), section])
   }
   return [...groups].map(([group, items]) => (
      <section key={group || STRING_SECTION_KEY_GROUP} className="space-y-3">
         {group ? <h2 className="text-xl font-bold">{group}</h2> : null}
         {items.map((section, index) => {
            const formatSectionTitleIndexLine75 = () => {
               const formatted = `${section.title}-${index}` as const
               return formatted
            }
            return (
               <details
                  key={section.id ?? formatSectionTitleIndexLine75()}
                  className="group rounded-3xl bg-card shadow-sm transition-colors open:bg-accent/40"
               >
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 text-base font-bold">
                     {section.title}
                     <ChevronDownIcon
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-primary transition-transform duration-300 group-open:rotate-180"
                     />
                  </summary>
                  <p className="whitespace-pre-line px-6 pb-6 text-base leading-9 text-muted-foreground">
                     {section.body}
                  </p>
               </details>
            )
         })}
      </section>
   ))
}

/**
 * Shared shell for the storefront policy pages (terms, shipping, returns,
 * contact).
 *
 * Their copy is long Persian prose, so it lives in `src/message/fa.json` with
 * the rest of the locale strings: nothing here hard-codes a sentence a lawyer or
 * a support lead may need to reword. Iranian e-commerce rules (the Consumer
 * Protection Act and `e-namad`) expect these pages to be reachable before
 * checkout, which is why the footer and the checkout summary link to them.
 */
export async function PolicyPage({
   namespace,
   sections,
   extra,
   showUpdated = true,
}: Readonly<{
   namespace: PolicyNamespace
   sections: PolicySectionData[]
   /** Anything the page renders beyond the prose, e.g. contact details. */
   showUpdated?: boolean
   extra?: React.ReactNode
}>) {
   const [t, document] = await Promise.all([
      getTranslations(namespace),
      getStorefrontContent(),
   ])
   const pageId = pageIdForNamespace[namespace]
   const page = document.content.pages[pageId]
   const pageTitle = page?.title ?? t('title')
   const intro = page?.intro ?? t('intro')
   const pageSections =
      page?.sections.map((section) => ({
         id: section.id,
         title: section.heading,
         body: section.body,
         group: section.group,
      })) ?? sections
   let dateLabel: string | null = null
   if (page?.updatedAt)
      dateLabel = runtimeT('formatLine111', {
         value0: new Date(page.updatedAt).toLocaleDateString(
            PERSIAN_REGION_LOCALE
         ),
      })
   else if (t.has(LAST_UPDATED)) dateLabel = t('lastUpdated')
   const structuredData = {
      '@context': 'https://schema.org',
      '@type': namespace === FAQ_PAGE ? FAQPAGE : WEB_PAGE,
      name: pageTitle,
      description: intro,
      inLanguage: 'fa-IR',
      ...(page?.updatedAt ? { dateModified: page.updatedAt } : {}),
      ...(namespace === FAQ_PAGE
         ? {
              mainEntity: pageSections.map((section) => ({
                 '@type': QUESTION,
                 name: section.title,
                 acceptedAnswer: {
                    '@type': ANSWER,
                    text: section.body,
                 },
              })),
           }
         : {}),
   }

   return (
      <>
         <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
               __html: JSON.stringify(structuredData).replaceAll(
                  VALUE_,
                  SCRIPT_LESS_THAN_ESCAPE
               ),
            }}
         />
         <div dir="rtl" className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
            <header className="mb-6 space-y-4 rounded-3xl bg-accent px-6 py-10 text-accent-foreground sm:px-10">
               <h1 className="text-3xl font-extrabold leading-snug sm:text-4xl">
                  {pageTitle}
               </h1>
               <p className="max-w-2xl text-base leading-8">{intro}</p>
               {showUpdated && dateLabel ? (
                  <p className="inline-flex rounded-full bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                     {dateLabel}
                  </p>
               ) : null}
            </header>

            <div className="space-y-4">
               {renderPolicySections(pageSections, namespace === FAQ_PAGE)}
               {extra}
            </div>

            {namespace === CONTACT_PAGE ? null : (
               <footer className="mt-6 space-y-1 rounded-3xl bg-muted/50 p-6 text-sm leading-7 sm:p-8">
                  <ContactDetails />
               </footer>
            )}
         </div>
      </>
   )
}

/**
 * Read `section1Title`/`section1Body` … for a namespace.
 *
 * Policy copy is ordered prose, so the keys are numbered rather than named: a
 * reword keeps its slot, and adding a clause is one pair of keys.
 */
export async function policySections(
   namespace: PolicyNamespace,
   count: number
): Promise<PolicySectionData[]> {
   const t = await getTranslations(namespace)
   /* next-intl's typed keys cannot be built dynamically, and the copy is
      numbered by design, so the key names are asserted once here rather than
      repeating seven literal pairs on every page. */
   const typed = t as unknown as (key: string) => string

   return Array.from({ length: count }, (_, index) => {
      const formatSectionLine208 = () => {
         const formatted = `section${index + 1}Title` as const
         return formatted
      }
      const formatSectionLine209 = () => {
         const formatted = `section${index + 1}Body` as const
         return formatted
      }
      return {
         title: typed(formatSectionLine208()),
         body: typed(formatSectionLine209()),
      }
   })
}

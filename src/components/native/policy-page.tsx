import { ContactDetails } from '@/components/content/contact-details'
import type { EditablePageId } from '@/lib/content-schema'
import { getStorefrontContent } from '@/lib/storefront-content'
import { getTranslations } from 'next-intl/server'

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

const pageIdForNamespace: Partial<Record<PolicyNamespace, EditablePageId>> = {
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
      return sections.map((section, index) => (
         <section
            key={section.id ?? `${section.title}-${index}`}
            className="space-y-2"
         >
            <h2 className="text-lg font-bold">{section.title}</h2>
            <p className="whitespace-pre-line text-sm leading-8 text-muted-foreground">
               {section.body}
            </p>
         </section>
      ))

   const groups = new Map<string, PolicySectionData[]>()
   for (const section of sections) {
      const group = section.group?.trim() ?? ''
      groups.set(group, [...(groups.get(group) ?? []), section])
   }
   return [...groups].map(([group, items]) => (
      <section key={group || 'faq'} className="space-y-3">
         {group ? <h2 className="text-xl font-bold">{group}</h2> : null}
         {items.map((section, index) => (
            <details
               key={section.id ?? `${section.title}-${index}`}
               className="group rounded-xl border border-border bg-card p-4"
            >
               <summary className="cursor-pointer font-bold marker:text-primary">
                  {section.title}
               </summary>
               <p className="mt-3 whitespace-pre-line text-sm leading-8 text-muted-foreground">
                  {section.body}
               </p>
            </details>
         ))}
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
   const page = pageId ? document.content.pages[pageId] : undefined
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
      dateLabel = `آخرین ویرایش: ${new Date(page.updatedAt).toLocaleDateString('fa-IR')}`
   else if (t.has('lastUpdated')) dateLabel = t('lastUpdated')
   const structuredData = {
      '@context': 'https://schema.org',
      '@type': namespace === 'faqPage' ? 'FAQPage' : 'WebPage',
      name: pageTitle,
      description: intro,
      inLanguage: 'fa-IR',
      ...(page?.updatedAt ? { dateModified: page.updatedAt } : {}),
      ...(namespace === 'faqPage'
         ? {
              mainEntity: pageSections.map((section) => ({
                 '@type': 'Question',
                 name: section.title,
                 acceptedAnswer: {
                    '@type': 'Answer',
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
                  '<',
                  String.raw`\u003c`
               ),
            }}
         />
         <div dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
            <header className="mb-8 space-y-2">
               <h1 className="text-3xl font-bold leading-relaxed">
                  {pageTitle}
               </h1>
               <p className="text-sm leading-7 text-muted-foreground">
                  {intro}
               </p>
               {showUpdated && dateLabel ? (
                  <p className="text-xs text-muted-foreground">{dateLabel}</p>
               ) : null}
            </header>

            <div className="space-y-6">
               {renderPolicySections(pageSections, namespace === 'faqPage')}
               {extra}
            </div>

            {namespace === 'contactPage' ? null : (
               <footer className="mt-10 space-y-1 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-7">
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

   return Array.from({ length: count }, (_, index) => ({
      title: typed(`section${index + 1}Title`),
      body: typed(`section${index + 1}Body`),
   }))
}

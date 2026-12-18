import type { EditablePage, EditablePageId } from '@/lib/content-schema'
import { getTranslations } from 'next-intl/server'

const pageDefinitions = [
   { id: 'about', namespace: 'aboutPage', count: 2 },
   { id: 'faq', namespace: 'faqPage', count: 5 },
   { id: 'terms', namespace: 'terms', count: 7 },
   { id: 'shipping', namespace: 'shippingPolicy', count: 5 },
   { id: 'returns', namespace: 'returnsPolicy', count: 6 },
   { id: 'privacy', namespace: 'privacy', count: 2 },
   { id: 'contact', namespace: 'contactPage', count: 2 },
] as const satisfies readonly {
   id: EditablePageId
   namespace: string
   count: number
}[]

export async function getEditablePageDefaults(): Promise<
   Partial<Record<EditablePageId, EditablePage>>
> {
   const entries = await Promise.all(
      pageDefinitions.map(async ({ id, namespace, count }) => {
         const t = await getTranslations(namespace)
         const typed = t as unknown as (key: string) => string
         return [
            id,
            {
               title: typed('title'),
               intro: typed('intro'),
               updatedAt: null,
               sections: Array.from({ length: count }, (_, index) => ({
                  id: `section-${index + 1}`,
                  heading: typed(`section${index + 1}Title`),
                  body: typed(`section${index + 1}Body`),
                  group: '',
               })),
            },
         ] as const
      })
   )
   return Object.fromEntries(entries)
}

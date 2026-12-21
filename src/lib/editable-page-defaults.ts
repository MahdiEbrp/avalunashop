import type { EditablePage, EditablePageId } from '@/lib/content-schema'
import { getTranslations } from 'next-intl/server'

const TITLE = 'title' as const
const INTRO = 'intro' as const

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
               title: typed(TITLE),
               intro: typed(INTRO),
               updatedAt: null,
               sections: Array.from({ length: count }, (_, index) => {
                  const formatSectionIndex_1 = () => {
                     const formatted = `section-${index + 1}` as const
                     return formatted
                  }
                  const formatSectionIndex_1Title = () => {
                     const formatted = `section${index + 1}Title` as const
                     return formatted
                  }
                  const formatSectionIndex_1Body = () => {
                     const formatted = `section${index + 1}Body` as const
                     return formatted
                  }
                  return {
                     id: formatSectionIndex_1(),
                     heading: typed(formatSectionIndex_1Title()),
                     body: typed(formatSectionIndex_1Body()),
                     group: '',
                  }
               }),
            },
         ] as const
      })
   )
   return Object.fromEntries(entries)
}

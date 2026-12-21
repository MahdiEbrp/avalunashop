'use client'

import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import {
   EDITABLE_PAGE_IDS,
   type EditablePage,
   type EditablePageId,
   type EditablePageSection,
} from '@/lib/content-schema'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const DISABLED_PAGE_SECTIONS_LE_40 = 40
const ID_SECTION_CRYPTO_RANDOM__8 = 8
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const STRING_PAGE_ID_FAQ = 'faq' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_content_editable_pages_editor' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const pageLabels: Record<EditablePageId, string> = {
   about: runtimeT('aboutLine14'),
   faq: runtimeT('faqLine15'),
   terms: runtimeT('termsLine16'),
   shipping: runtimeT('shippingLine17'),
   returns: runtimeT('returnsLine18'),
   privacy: runtimeT('privacyLine19'),
   contact: runtimeT('contactLine20'),
}

export function EditablePagesEditor({
   defaults,
   pages,
   onChange,
}: Readonly<{
   defaults: Partial<Record<EditablePageId, EditablePage>>
   pages: Partial<Record<EditablePageId, EditablePage>>
   onChange: (pages: Partial<Record<EditablePageId, EditablePage>>) => void
}>) {
   return (
      <section className="space-y-5 rounded-xl border bg-card p-5">
         <div>
            <h2 className="text-lg font-bold">{runtimeT('textLine35')}</h2>
            <p className="text-sm text-muted-foreground">
               {runtimeT('textLine36')}
            </p>
         </div>
         {EDITABLE_PAGE_IDS.map((id) => {
            const page = pages[id] ?? defaults[id]
            if (!page) return null
            return (
               <fieldset key={id} className="space-y-3 rounded-lg border p-4">
                  <legend className="px-2 font-bold">{pageLabels[id]}</legend>
                  <label className="block space-y-1">
                     <span>
                        {runtimeT('textLine48')}
                        {pageLabels[id]}
                     </span>
                     <ControlInput
                        aria-label={runtimeT('formatLine50', {
                           value0: pageLabels[id],
                        })}
                        className="w-full rounded-lg border bg-background p-2"
                        value={page.title}
                        maxLength={160}
                        onChange={(event) => {
                           updatePage(
                              id,
                              { title: event.target.value },
                              page,
                              pages,
                              onChange
                           )
                        }}
                     />
                  </label>
                  <label className="block space-y-1">
                     <span>
                        {runtimeT('textLine66')}
                        {pageLabels[id]}
                     </span>
                     <ControlTextarea
                        aria-label={runtimeT('formatLine68', {
                           value0: pageLabels[id],
                        })}
                        className="min-h-20 w-full rounded-lg border bg-background p-2"
                        value={page.intro}
                        maxLength={1000}
                        onChange={(event) => {
                           updatePage(
                              id,
                              { intro: event.target.value },
                              page,
                              pages,
                              onChange
                           )
                        }}
                     />
                  </label>
                  {page.sections.map((section, index) => (
                     <PageSectionEditor
                        key={section.id}
                        pageId={id}
                        page={page}
                        pages={pages}
                        defaults={defaults}
                        section={section}
                        index={index}
                        onChange={onChange}
                     />
                  ))}
                  <Button
                     type="button"
                     variant="outline"
                     disabled={
                        page.sections.length >= DISABLED_PAGE_SECTIONS_LE_40
                     }
                     onClick={() => {
                        const formatSectionLine115 =
                           `section-${crypto.randomUUID().slice(0, ID_SECTION_CRYPTO_RANDOM__8)}` as const
                        updatePage(
                           id,
                           {
                              sections: [
                                 ...page.sections,
                                 {
                                    id: formatSectionLine115,
                                    heading: runtimeT('headingLine107'),
                                    body: '',
                                    group: '',
                                 },
                              ],
                           },
                           page,
                           pages,
                           onChange
                        )
                     }}
                  >
                     {runtimeT('textLine118')}
                  </Button>
                  {pages[id]?.updatedAt ? (
                     <p className="text-xs text-muted-foreground">
                        {runtimeT('textLine122')}{' '}
                        {new Date(pages[id].updatedAt).toLocaleDateString(
                           PERSIAN_REGION_LOCALE
                        )}
                     </p>
                  ) : null}
               </fieldset>
            )
         })}
      </section>
   )
}

function PageSectionEditor({
   pageId,
   page,
   pages,
   defaults,
   section,
   index,
   onChange,
}: Readonly<{
   pageId: EditablePageId
   page: EditablePage
   pages: Partial<Record<EditablePageId, EditablePage>>
   defaults: Partial<Record<EditablePageId, EditablePage>>
   section: EditablePageSection
   index: number
   onChange: (pages: Partial<Record<EditablePageId, EditablePage>>) => void
}>) {
   const sectionLabel = runtimeT('formatLine153', {
      value0: pageLabels[pageId],
      value1: index + 1,
   })
   const updateSection = (patch: Partial<EditablePageSection>) => {
      updatePage(
         pageId,
         {
            sections: page.sections.map((item) =>
               item.id === section.id ? { ...item, ...patch } : item
            ),
         },
         page,
         pages,
         onChange
      )
   }
   return (
      <div className="space-y-2 rounded-lg border border-border/70 p-3">
         <label className="block space-y-1">
            <span>
               {runtimeT('textLine48')}
               {sectionLabel}
            </span>
            <ControlInput
               aria-label={runtimeT('formatLine50', { value0: sectionLabel })}
               className="w-full rounded-lg border bg-background p-2"
               value={section.heading}
               maxLength={160}
               onChange={(event) => {
                  updateSection({ heading: event.target.value })
               }}
            />
         </label>
         {pageId === STRING_PAGE_ID_FAQ ? (
            <label className="block space-y-1">
               <span>
                  {runtimeT('textLine183')}
                  {sectionLabel}
               </span>
               <ControlInput
                  aria-label={runtimeT('formatLine185', {
                     value0: sectionLabel,
                  })}
                  className="w-full rounded-lg border bg-background p-2"
                  value={section.group}
                  maxLength={100}
                  onChange={(event) => {
                     updateSection({ group: event.target.value })
                  }}
               />
            </label>
         ) : null}
         <label className="block space-y-1">
            <span>
               {runtimeT('textLine196')}
               {sectionLabel}
            </span>
            <ControlTextarea
               aria-label={runtimeT('formatLine198', { value0: sectionLabel })}
               className="min-h-28 w-full rounded-lg border bg-background p-2"
               value={section.body}
               maxLength={10_000}
               onChange={(event) => {
                  updateSection({ body: event.target.value })
               }}
            />
         </label>
         <div className="flex flex-wrap gap-2">
            <Button
               type="button"
               variant="outline"
               disabled={index === 0}
               onClick={() => {
                  movePageSection(pageId, index, -1, page, pages, onChange)
               }}
            >
               {runtimeT('textLine215')}
            </Button>
            <Button
               type="button"
               variant="outline"
               disabled={index === page.sections.length - 1}
               onClick={() => {
                  movePageSection(pageId, index, 1, page, pages, onChange)
               }}
            >
               {runtimeT('textLine225')}
            </Button>
            <Button
               type="button"
               variant="outline"
               disabled={page.sections.length <= 1}
               onClick={() => {
                  updatePage(
                     pageId,
                     {
                        sections: page.sections.filter(
                           (item) => item.id !== section.id
                        ),
                     },
                     page,
                     pages,
                     onChange
                  )
               }}
            >
               {runtimeT('textLine245')}
            </Button>
         </div>
         {defaults[pageId]?.sections.some((item) => item.id === section.id) ? (
            <span className="text-xs text-muted-foreground">
               {runtimeT('textLine250')}
            </span>
         ) : null}
      </div>
   )
}

function updatePage(
   id: EditablePageId,
   patch: Partial<EditablePage>,
   page: EditablePage,
   pages: Partial<Record<EditablePageId, EditablePage>>,
   onChange: (pages: Partial<Record<EditablePageId, EditablePage>>) => void
) {
   onChange({
      ...pages,
      [id]: { ...page, ...patch, updatedAt: new Date().toISOString() },
   })
}

export function movePageSection(
   id: EditablePageId,
   index: number,
   direction: -1 | 1,
   page: EditablePage,
   pages: Partial<Record<EditablePageId, EditablePage>>,
   onChange: (pages: Partial<Record<EditablePageId, EditablePage>>) => void
) {
   const target = index + direction
   if (target < 0 || target >= page.sections.length) return
   const sections = [...page.sections]
   const [item] = sections.splice(index, 1)
   if (!item) return
   sections.splice(target, 0, item)
   updatePage(id, { sections }, page, pages, onChange)
}

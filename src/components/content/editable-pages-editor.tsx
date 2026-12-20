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

const pageLabels: Record<EditablePageId, string> = {
   about: 'درباره ما',
   faq: 'پرسش‌های متداول',
   terms: 'شرایط استفاده',
   shipping: 'روش ارسال',
   returns: 'بازگشت کالا',
   privacy: 'حریم خصوصی',
   contact: 'تماس با ما',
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
            <h2 className="text-lg font-bold">صفحات و پرسش‌های متداول</h2>
            <p className="text-sm text-muted-foreground">
               متن ساده و امن ذخیره می‌شود؛ HTML و MDX اجرا نمی‌شوند. هر ذخیره
               نسخهٔ محتوایی جدید می‌سازد و تاریخ ویرایش را به‌روز می‌کند.
            </p>
         </div>
         {EDITABLE_PAGE_IDS.map((id) => {
            const page = pages[id] ?? defaults[id]
            if (!page) return null
            return (
               <fieldset key={id} className="space-y-3 rounded-lg border p-4">
                  <legend className="px-2 font-bold">{pageLabels[id]}</legend>
                  <label className="block space-y-1">
                     <span>عنوان {pageLabels[id]}</span>
                     <ControlInput
                        aria-label={`عنوان ${pageLabels[id]}`}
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
                     <span>مقدمه {pageLabels[id]}</span>
                     <ControlTextarea
                        aria-label={`مقدمه ${pageLabels[id]}`}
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
                     disabled={page.sections.length >= 40}
                     onClick={() => {
                        updatePage(
                           id,
                           {
                              sections: [
                                 ...page.sections,
                                 {
                                    id: `section-${crypto.randomUUID().slice(0, 8)}`,
                                    heading: 'عنوان بخش تازه',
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
                     افزودن بخش
                  </Button>
                  {pages[id]?.updatedAt ? (
                     <p className="text-xs text-muted-foreground">
                        آخرین ویرایش:{' '}
                        {new Date(pages[id].updatedAt).toLocaleDateString(
                           'fa-IR'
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
   const sectionLabel = `${pageLabels[pageId]}، بخش ${index + 1}`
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
            <span>عنوان {sectionLabel}</span>
            <ControlInput
               aria-label={`عنوان ${sectionLabel}`}
               className="w-full rounded-lg border bg-background p-2"
               value={section.heading}
               maxLength={160}
               onChange={(event) => {
                  updateSection({ heading: event.target.value })
               }}
            />
         </label>
         {pageId === 'faq' ? (
            <label className="block space-y-1">
               <span>گروه {sectionLabel}</span>
               <ControlInput
                  aria-label={`گروه ${sectionLabel}`}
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
            <span>متن {sectionLabel}</span>
            <ControlTextarea
               aria-label={`متن ${sectionLabel}`}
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
               جابجایی بخش به بالا
            </Button>
            <Button
               type="button"
               variant="outline"
               disabled={index === page.sections.length - 1}
               onClick={() => {
                  movePageSection(pageId, index, 1, page, pages, onChange)
               }}
            >
               جابجایی بخش به پایین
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
               حذف بخش
            </Button>
         </div>
         {defaults[pageId]?.sections.some((item) => item.id === section.id) ? (
            <span className="text-xs text-muted-foreground">
               محتوای پیش‌فرض قابل ویرایش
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

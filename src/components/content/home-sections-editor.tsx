'use client'

import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import type { StorefrontHomeSection } from '@/lib/content-schema'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

import { LinkPicker } from './link-picker'

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_content_home_sections_editor' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const labels: Record<StorefrontHomeSection['id'], string> = {
   hero: runtimeT('heroLine11'),
   shortcuts: runtimeT('shortcutsLine12'),
   offers: runtimeT('offersLine13'),
   discounted: runtimeT('discountedLine14'),
   promos: runtimeT('promosLine15'),
   categories: runtimeT('categoriesLine16'),
   newArrivals: runtimeT('newArrivalsLine17'),
   brands: runtimeT('brandsLine18'),
   magazine: runtimeT('magazineLine19'),
   seo: runtimeT('seoLine20'),
}

export function reorderHomeSections(
   sections: StorefrontHomeSection[],
   index: number,
   direction: -1 | 1
): StorefrontHomeSection[] {
   const target = index + direction
   if (target < 0 || target >= sections.length) return sections
   const next = [...sections]
   const [item] = next.splice(index, 1)
   if (!item) return sections
   next.splice(target, 0, item)
   return next.map((section, sortOrder) => ({ ...section, sortOrder }))
}

export function HomeSectionsEditor({
   sections,
   onChange,
}: Readonly<{
   sections: StorefrontHomeSection[]
   onChange: (sections: StorefrontHomeSection[]) => void
}>) {
   function update(
      id: StorefrontHomeSection['id'],
      patch: Partial<StorefrontHomeSection>
   ) {
      onChange(
         sections.map((section) =>
            section.id === id ? { ...section, ...patch } : section
         )
      )
   }
   function move(index: number, direction: -1 | 1) {
      onChange(reorderHomeSections(sections, index, direction))
   }
   return (
      <section className="space-y-4 rounded-xl border bg-card p-5">
         <div>
            <h2 className="text-lg font-bold">{runtimeT('textLine60')}</h2>
            <p className="text-sm text-muted-foreground">
               {runtimeT('textLine61')}
            </p>
         </div>
         {sections
            .toSorted((a, b) => a.sortOrder - b.sortOrder)
            .map((section, index) => (
               <fieldset
                  key={section.id}
                  className="grid gap-3 rounded-lg border p-4 md:grid-cols-2"
               >
                  <legend className="px-2 font-bold">
                     {labels[section.id]}
                  </legend>
                  <label className="flex items-center gap-2">
                     <ControlInput
                        type="checkbox"
                        checked={section.visible}
                        onChange={(event) => {
                           update(section.id, { visible: event.target.checked })
                        }}
                     />
                     {runtimeT('textLine83')}
                  </label>
                  <div className="flex gap-2">
                     <Button
                        type="button"
                        variant="outline"
                        disabled={index === 0}
                        onClick={() => {
                           move(index, -1)
                        }}
                     >
                        {runtimeT('textLine94')}
                     </Button>
                     <Button
                        type="button"
                        variant="outline"
                        disabled={index === sections.length - 1}
                        onClick={() => {
                           move(index, 1)
                        }}
                     >
                        {runtimeT('textLine104')}
                     </Button>
                  </div>
                  <label className="space-y-1">
                     <span>
                        {runtimeT('textLine109')}
                        {labels[section.id]}
                     </span>
                     <ControlInput
                        aria-label={runtimeT('formatLine111', {
                           value0: labels[section.id],
                        })}
                        className="w-full rounded-lg border bg-background p-2"
                        maxLength={120}
                        value={section.heading}
                        onChange={(event) => {
                           update(section.id, { heading: event.target.value })
                        }}
                     />
                  </label>
                  <label className="space-y-1">
                     <span>
                        {runtimeT('textLine121')}
                        {labels[section.id]}
                     </span>
                     <ControlTextarea
                        aria-label={runtimeT('formatLine123', {
                           value0: labels[section.id],
                        })}
                        className="min-h-20 w-full rounded-lg border bg-background p-2"
                        maxLength={1000}
                        value={section.description}
                        onChange={(event) => {
                           update(section.id, {
                              description: event.target.value,
                           })
                        }}
                     />
                  </label>
                  <LinkPicker
                     label={runtimeT('formatLine135', {
                        value0: labels[section.id],
                     })}
                     value={section.href ?? ''}
                     onChange={(href) => {
                        update(section.id, { href: href || null })
                     }}
                  />
                  <label className="space-y-1">
                     <span>
                        {runtimeT('textLine142')}
                        {labels[section.id]}
                     </span>
                     <ControlInput
                        aria-label={runtimeT('formatLine144', {
                           value0: labels[section.id],
                        })}
                        className="w-full rounded-lg border bg-background p-2"
                        maxLength={80}
                        value={section.linkLabel}
                        onChange={(event) => {
                           update(section.id, { linkLabel: event.target.value })
                        }}
                     />
                  </label>
               </fieldset>
            ))}
      </section>
   )
}

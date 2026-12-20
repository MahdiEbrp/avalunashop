'use client'

import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import type { StorefrontHomeSection } from '@/lib/content-schema'

import { LinkPicker } from './link-picker'

const labels: Record<StorefrontHomeSection['id'], string> = {
   hero: 'بنر اصلی',
   shortcuts: 'دسته‌بندی‌های سریع',
   offers: 'پیشنهادهای ویژه',
   discounted: 'محصولات تخفیف‌دار',
   promos: 'بنرهای تبلیغاتی',
   categories: 'دسته‌بندی‌ها',
   newArrivals: 'تازه‌رسیده‌ها',
   brands: 'برندها',
   magazine: 'مجله و مقاله‌ها',
   seo: 'معرفی فروشگاه',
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
            <h2 className="text-lg font-bold">چیدمان صفحهٔ اصلی</h2>
            <p className="text-sm text-muted-foreground">
               ترتیب، نمایش و متن‌های محدود هر بخش را بدون تغییر کد مدیریت کنید.
               لینک بیرونی فقط با HTTPS امن پذیرفته می‌شود.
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
                     نمایش این بخش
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
                        بالا
                     </Button>
                     <Button
                        type="button"
                        variant="outline"
                        disabled={index === sections.length - 1}
                        onClick={() => {
                           move(index, 1)
                        }}
                     >
                        پایین
                     </Button>
                  </div>
                  <label className="space-y-1">
                     <span>عنوان بخش {labels[section.id]}</span>
                     <ControlInput
                        aria-label={`عنوان بخش ${labels[section.id]}`}
                        className="w-full rounded-lg border bg-background p-2"
                        maxLength={120}
                        value={section.heading}
                        onChange={(event) => {
                           update(section.id, { heading: event.target.value })
                        }}
                     />
                  </label>
                  <label className="space-y-1">
                     <span>متن بخش {labels[section.id]}</span>
                     <ControlTextarea
                        aria-label={`متن بخش ${labels[section.id]}`}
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
                     label={`پیوند بخش ${labels[section.id]}`}
                     value={section.href ?? ''}
                     onChange={(href) => {
                        update(section.id, { href: href || null })
                     }}
                  />
                  <label className="space-y-1">
                     <span>عنوان پیوند {labels[section.id]}</span>
                     <ControlInput
                        aria-label={`عنوان پیوند ${labels[section.id]}`}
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

'use client'
import { MediaField } from '@/components/admin/shared/media-field'
import { Button } from '@/components/admin/ui/button'
import {
   type ContentDocument,
   type ContentIconName,
   type ContentMenuItem,
   type ContentRegion,
   type EditablePage,
   type EditablePageId,
   type StorefrontContent,
   visibleMenu,
} from '@/lib/content-schema'
import { useState } from 'react'

import { ContentIcon } from './content-icon'
import { ContentPreview } from './content-preview'
import { EditablePagesEditor } from './editable-pages-editor'
import { HomeSectionsEditor } from './home-sections-editor'
import { IconPicker } from './icon-picker'
import { LinkPicker } from './link-picker'

const menuLimits: Record<ContentRegion, number> = {
   header: 30,
   drawer: 30,
   bottom: 6,
   footer: 60,
}
const regionNames: Record<ContentRegion, string> = {
   header: 'منوی سربرگ',
   drawer: 'منوی کشویی موبایل',
   bottom: 'نوار پایین موبایل',
   footer: 'پیوندهای پابرگ',
}

function dateTimeLocal(value: string | null) {
   if (!value) return ''
   const date = new Date(value)
   return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16)
}
function newItem(i: number): ContentMenuItem {
   return {
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      label: 'پیوند جدید',
      href: '/',
      icon: 'none',
      visible: true,
      sortOrder: i,
      group: '',
      action: 'link',
   }
}
export function ContentSettingsForm({
   initialDocument,
   categories,
   pageDefaults = {},
}: Readonly<{
   initialDocument: ContentDocument
   categories: { id: string; title: string }[]
   pageDefaults?: Partial<Record<EditablePageId, EditablePage>>
}>) {
   const [document, setDocument] = useState(initialDocument)
   const [busy, setBusy] = useState(false)
   const [notice, setNotice] = useState('')
   const patchContent = (patch: Partial<StorefrontContent>) => {
      setDocument((d) => ({ ...d, content: { ...d.content, ...patch } }))
   }
   const updateItem = (
      region: ContentRegion,
      id: string,
      patch: Partial<ContentMenuItem>
   ) => {
      patchContent({
         menus: {
            ...document.content.menus,
            [region]: document.content.menus[region].map((x) =>
               x.id === id ? { ...x, ...patch } : x
            ),
         },
      })
   }
   const move = (region: ContentRegion, index: number, direction: -1 | 1) => {
      const items = [...document.content.menus[region]]
      const next = index + direction
      if (next < 0 || next >= items.length) return
      const moved = items[index]
      items[index] = items[next]
      items[next] = moved
      patchContent({
         menus: {
            ...document.content.menus,
            [region]: items.map((x, i) => ({ ...x, sortOrder: i })),
         },
      })
   }
   const save = async () => {
      setBusy(true)
      setNotice('')
      try {
         const r = await fetch('/api/admin/settings/content', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(document),
         })
         const body = await r.json()
         if (!r.ok) throw new Error(body.message ?? 'ذخیره انجام نشد')
         setDocument(body)
         setNotice('تغییرات ذخیره شد و در فروشگاه اعمال می‌شود.')
      } catch (error) {
         setNotice(
            error instanceof Error
               ? `ذخیره ناموفق: ${error.message}`
               : 'ذخیره ناموفق'
         )
      } finally {
         setBusy(false)
      }
   }
   const c = document.content
   return (
      <div className="space-y-6">
         <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-lg font-bold">اطلاعیه فروشگاه</h2>
            <label className="flex flex-wrap items-center gap-2">
               <input
                  type="checkbox"
                  checked={c.announcement.enabled}
                  onChange={(e) => {
                     patchContent({
                        announcement: {
                           ...c.announcement,
                           enabled: e.target.checked,
                        },
                     })
                  }}
               />
               فعال‌سازی اطلاعیه
            </label>
            <label className="block">
               متن اطلاعیه
               <input
                  className="mt-1 w-full rounded-lg border bg-background p-2"
                  maxLength={300}
                  value={c.announcement.text}
                  onChange={(e) => {
                     patchContent({
                        announcement: {
                           ...c.announcement,
                           text: e.target.value,
                        },
                     })
                  }}
               />
            </label>
            <LinkPicker
               value={c.announcement.href}
               onChange={(href) => {
                  patchContent({ announcement: { ...c.announcement, href } })
               }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
               <label>
                  شروع زمان‌بندی
                  <input
                     type="datetime-local"
                     className="mt-1 block rounded-lg border bg-background p-2"
                     value={dateTimeLocal(c.announcement.startsAt)}
                     onChange={(e) => {
                        patchContent({
                           announcement: {
                              ...c.announcement,
                              startsAt: e.target.value
                                 ? new Date(e.target.value).toISOString()
                                 : null,
                           },
                        })
                     }}
                  />
               </label>
               <label>
                  پایان زمان‌بندی
                  <input
                     type="datetime-local"
                     className="mt-1 block rounded-lg border bg-background p-2"
                     value={dateTimeLocal(c.announcement.endsAt)}
                     onChange={(e) => {
                        patchContent({
                           announcement: {
                              ...c.announcement,
                              endsAt: e.target.value
                                 ? new Date(e.target.value).toISOString()
                                 : null,
                           },
                        })
                     }}
                  />
               </label>
            </div>
            <p className="text-xs text-muted-foreground">
               بستن اطلاعیه در مرورگر تا ویرایش بعدی به‌خاطر سپرده می‌شود.
            </p>
         </section>
         {(Object.keys(regionNames) as ContentRegion[]).map((region) => (
            <section
               key={region}
               className="space-y-3 rounded-xl border bg-card p-5"
            >
               <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">{regionNames[region]}</h2>
                  <Button
                     type="button"
                     variant="outline"
                     disabled={c.menus[region].length >= menuLimits[region]}
                     onClick={() => {
                        patchContent({
                           menus: {
                              ...c.menus,
                              [region]: [
                                 ...c.menus[region],
                                 newItem(c.menus[region].length),
                              ],
                           },
                        })
                     }}
                  >
                     افزودن پیوند
                  </Button>
               </div>
               <ContentPreview content={c} region={region} />
               {visibleMenu(c, region).length === 0 && (
                  <p className="text-sm text-muted-foreground">
                     مورد نمایانی وجود ندارد.
                  </p>
               )}
               {c.menus[region].map((item, index) => (
                  <div
                     key={item.id}
                     className="grid gap-2 rounded-lg border p-3 md:grid-cols-2"
                  >
                     <input
                        aria-label="عنوان"
                        className="rounded border bg-background p-2"
                        value={item.label}
                        onChange={(e) => {
                           updateItem(region, item.id, {
                              label: e.target.value,
                           })
                        }}
                     />
                     <LinkPicker
                        label="پیوند"
                        disabled={item.action !== 'link'}
                        value={item.href}
                        onChange={(href) => {
                           updateItem(region, item.id, { href })
                        }}
                     />
                     <IconPicker
                        value={item.icon}
                        onChange={(icon) => {
                           updateItem(region, item.id, { icon })
                        }}
                     />
                     <input
                        aria-label="گروه منو"
                        placeholder="گروه (اختیاری)"
                        className="rounded border bg-background p-2"
                        value={item.group}
                        onChange={(e) => {
                           updateItem(region, item.id, {
                              group: e.target.value,
                           })
                        }}
                     />
                     <div className="flex flex-wrap items-center gap-2">
                        <ContentIcon name={item.icon} />
                        <label className="text-xs">
                           <input
                              type="checkbox"
                              disabled={item.action !== 'link'}
                              checked={item.visible}
                              onChange={(e) => {
                                 updateItem(region, item.id, {
                                    visible: e.target.checked,
                                 })
                              }}
                           />{' '}
                           نمایان
                        </label>
                        <Button
                           type="button"
                           variant="ghost"
                           size="icon"
                           aria-label="جابجایی به بالا"
                           onClick={() => {
                              move(region, index, -1)
                           }}
                        >
                           ↑
                        </Button>
                        <Button
                           type="button"
                           variant="ghost"
                           size="icon"
                           aria-label="جابجایی به پایین"
                           onClick={() => {
                              move(region, index, 1)
                           }}
                        >
                           ↓
                        </Button>
                        <Button
                           type="button"
                           variant="ghost"
                           size="icon"
                           disabled={item.action !== 'link'}
                           className="text-destructive disabled:opacity-40"
                           aria-label="حذف"
                           onClick={() => {
                              patchContent({
                                 menus: {
                                    ...c.menus,
                                    [region]: c.menus[region].filter(
                                       (x) => x.id !== item.id
                                    ),
                                 },
                              })
                           }}
                        >
                           ×
                        </Button>
                     </div>
                  </div>
               ))}
            </section>
         ))}
         <section className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="text-lg font-bold">نمایش دسته‌بندی‌ها</h2>
            <p className="text-sm text-muted-foreground">
               تصویر امن دسته‌بندی مقدم است؛ در نبود تصویر، آیکن انتخابی و سپس
               حرف نخست فارسی نمایش داده می‌شود.
            </p>
            {categories.map((cat) => (
               <label
                  key={cat.id}
                  className="flex items-center justify-between gap-3 border-b py-2"
               >
                  {cat.title}
                  <IconPicker
                     label={`آیکن ${cat.title}`}
                     value={c.categoryIcons[cat.id] ?? 'none'}
                     onChange={(icon) => {
                        patchContent({
                           categoryIcons: {
                              ...c.categoryIcons,
                              [cat.id]: icon,
                           },
                        })
                     }}
                  />
               </label>
            ))}
         </section>
         <HomeSectionsEditor
            sections={c.homepage.sections}
            onChange={(sections) => {
               patchContent({ homepage: { sections } })
            }}
         />
         <EditablePagesEditor
            defaults={pageDefaults}
            pages={c.pages}
            onChange={(pages) => {
               patchContent({ pages })
            }}
         />
         <section className="grid gap-3 rounded-xl border bg-card p-5 md:grid-cols-2">
            <h2 className="text-lg font-bold md:col-span-2">
               اطلاعات تماس تأییدشده
            </h2>
            {(['email', 'phone', 'hours', 'address'] as const).map((key) => (
               <label key={key} className="block">
                  {
                     {
                        email: 'ایمیل',
                        phone: 'تلفن',
                        hours: 'ساعات پاسخگویی',
                        address: 'نشانی',
                     }[key]
                  }
                  <input
                     dir={key === 'email' || key === 'phone' ? 'ltr' : 'rtl'}
                     className="mt-1 w-full rounded border bg-background p-2"
                     value={c.contact[key]}
                     onChange={(e) => {
                        patchContent({
                           contact: { ...c.contact, [key]: e.target.value },
                        })
                     }}
                  />
               </label>
            ))}
         </section>
         <RepeatableList
            title="شبکه‌های اجتماعی"
            items={c.socials}
            onChange={(socials) => {
               patchContent({ socials })
            }}
         />
         <TrustList
            items={c.trust}
            onChange={(trust) => {
               patchContent({ trust })
            }}
         />
         <div className="sticky bottom-3 flex items-center gap-3 rounded-xl border bg-background/95 p-3 shadow">
            <Button
               type="button"
               disabled={busy}
               onClick={() => {
                  void save()
               }}
            >
               {busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
            </Button>
            <span role="status" aria-live="polite">
               {notice}
            </span>
         </div>
      </div>
   )
}
function RepeatableList({
   title,
   items,
   onChange,
}: Readonly<{
   title: string
   items: { id: string; label: string; href: string; icon: ContentIconName }[]
   onChange: (
      v: { id: string; label: string; href: string; icon: ContentIconName }[]
   ) => void
}>) {
   return (
      <section className="space-y-3 rounded-xl border bg-card p-5">
         <h2 className="text-lg font-bold">{title}</h2>
         {items.map((item, i) => (
            <div key={item.id} className="flex flex-wrap gap-2">
               <input
                  aria-label="عنوان"
                  className="rounded border bg-background p-2"
                  value={item.label}
                  onChange={(e) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, label: e.target.value } : x
                        )
                     )
                  }}
               />
               <LinkPicker
                  value={item.href}
                  onChange={(href) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, href } : x))
                     )
                  }}
               />
               <IconPicker
                  value={item.icon}
                  onChange={(icon) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, icon } : x))
                     )
                  }}
               />
               <Button
                  variant="outline"
                  onClick={() => {
                     onChange(items.filter((_, j) => j !== i))
                  }}
               >
                  حذف
               </Button>
            </div>
         ))}
         <Button
            variant="outline"
            onClick={() => {
               onChange([
                  ...items,
                  {
                     id: `social-${crypto.randomUUID().slice(0, 8)}`,
                     label: 'شبکه اجتماعی',
                     href: 'https://',
                     icon: 'link',
                  },
               ])
            }}
         >
            افزودن شبکه
         </Button>
      </section>
   )
}
function TrustList({
   items,
   onChange,
}: Readonly<{
   items: StorefrontContent['trust']
   onChange: (v: StorefrontContent['trust']) => void
}>) {
   return (
      <section className="space-y-3 rounded-xl border bg-card p-5">
         <h2 className="text-lg font-bold">نشان‌های اعتماد و مجوز</h2>
         {items.map((item, i) => (
            <div key={item.id} className="space-y-2 rounded-lg border p-3">
               <input
                  aria-label="عنوان نشان"
                  className="rounded border bg-background p-2"
                  value={item.label}
                  onChange={(e) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, label: e.target.value } : x
                        )
                     )
                  }}
               />
               <LinkPicker
                  label="پیوند نشان"
                  value={item.href}
                  onChange={(href) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, href } : x))
                     )
                  }}
               />
               <MediaField
                  value={item.image ? [item.image] : []}
                  onChange={(url) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, image: url } : x
                        )
                     )
                  }}
                  onRemove={() => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, image: '' } : x))
                     )
                  }}
               />
               <Button
                  variant="outline"
                  onClick={() => {
                     onChange(items.filter((_, j) => j !== i))
                  }}
               >
                  حذف نشان
               </Button>
            </div>
         ))}
         <Button
            variant="outline"
            onClick={() => {
               onChange([
                  ...items,
                  {
                     id: `trust-${crypto.randomUUID().slice(0, 8)}`,
                     label: 'نشان تأییدشده',
                     href: '/',
                     image: '',
                  },
               ])
            }}
         >
            افزودن نشان
         </Button>
      </section>
   )
}

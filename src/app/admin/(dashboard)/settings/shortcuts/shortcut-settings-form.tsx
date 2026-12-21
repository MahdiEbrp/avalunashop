'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ShortcutIcons } from '@/components/home/shortcut-icons'
import { useSyncedState } from '@/hooks/use-synced-state'
import {
   SHORTCUT_ICONS,
   type ShortcutSetting,
   buildHomeShortcuts,
   shortcutSettingsSchema,
} from '@/lib/home-shortcuts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

interface CategoryChoice {
   id: string
   title: string
   image: string | null
   sortOrder: number
}

export function ShortcutSettingsForm({
   categories,
   initialSettings,
}: Readonly<{
   categories: CategoryChoice[]
   initialSettings: ShortcutSetting[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminShortcuts)
   const router = useRouter()
   const serverEntries = useMemo<ShortcutSetting[]>(
      () =>
         categories.map(
            (category) =>
               initialSettings.find(
                  (entry) => entry.categoryId === category.id
               ) ?? {
                  categoryId: category.id,
                  icon: null,
                  visible: true,
                  sortOrder: category.sortOrder,
               }
         ),
      [categories, initialSettings]
   )
   const [entries, setEntries] = useSyncedState(serverEntries)
   const [saving, setSaving] = useState(false)
   const [result, setResult] = useState<'saved' | 'error' | null>(null)
   const valid = shortcutSettingsSchema.safeParse(entries).success

   function update(id: string, change: Partial<ShortcutSetting>) {
      setEntries((current) =>
         current.map((entry) =>
            entry.categoryId === id ? { ...entry, ...change } : entry
         )
      )
      setResult(null)
   }

   async function save() {
      setSaving(true)
      setResult(null)
      try {
         const response = await fetch('/api/admin/settings/shortcuts', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
               entries.filter(
                  (entry, index) =>
                     entry.icon !== null ||
                     !entry.visible ||
                     entry.sortOrder !== categories[index].sortOrder
               )
            ),
         })
         if (!response.ok) throw new Error('SAVE_FAILED')
         setResult('saved')
         router.refresh()
      } catch {
         setResult('error')
      } finally {
         setSaving(false)
      }
   }

   return (
      <div className="space-y-6">
         <p className="text-sm text-muted-foreground">{t('eligibility')}</p>
         {categories.length === 0 && <p>{t('empty')}</p>}
         <div className="space-y-3">
            {categories.map((category, index) => {
               const entry =
                  entries.find(
                     (current) => current.categoryId === category.id
                  ) ?? serverEntries[index]
               return (
                  <fieldset
                     key={category.id}
                     disabled={saving}
                     className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3"
                  >
                     <legend className="px-2 font-medium">
                        {category.title}
                     </legend>
                     <label className="flex items-center gap-2">
                        <Checkbox
                           checked={entry.visible}
                           onCheckedChange={(checked) => {
                              update(category.id, { visible: checked === true })
                           }}
                        />
                        {t('visible')}
                     </label>
                     <label className="space-y-2">
                        <span>{t('order')}</span>
                        <Input
                           aria-label={`${t('order')} ${category.title}`}
                           type="number"
                           min={0}
                           max={100_000}
                           value={entry.sortOrder}
                           onChange={(event) => {
                              update(category.id, {
                                 sortOrder: Number(event.target.value),
                              })
                           }}
                        />
                     </label>
                     <div className="space-y-2">
                        <span>{t('icon')}</span>
                        <Select
                           value={entry.icon ?? 'auto'}
                           disabled={saving}
                           onValueChange={(value) => {
                              update(category.id, {
                                 icon:
                                    value === 'auto'
                                       ? null
                                       : (value as NonNullable<
                                            ShortcutSetting['icon']
                                         >),
                              })
                           }}
                        >
                           <SelectTrigger
                              aria-label={`${t('icon')} ${category.title}`}
                           >
                              <SelectValue />
                           </SelectTrigger>
                           <SelectContent>
                              <SelectItem value="auto">{t('auto')}</SelectItem>
                              {SHORTCUT_ICONS.map((icon) => (
                                 <SelectItem key={icon} value={icon}>
                                    {t(`icons.${icon}`)}
                                 </SelectItem>
                              ))}
                           </SelectContent>
                        </Select>
                     </div>
                  </fieldset>
               )
            })}
         </div>
         {!valid && (
            <p role="alert" className="text-sm text-destructive">
               {t('invalid')}
            </p>
         )}
         <section
            className="space-y-3 rounded-xl border bg-card p-4"
            aria-label={t('preview')}
         >
            <h2 className="font-medium">{t('preview')}</h2>
            <p className="text-sm text-muted-foreground">{t('previewNote')}</p>
            <ShortcutIcons
               items={buildHomeShortcuts(
                  categories.map((category) => ({
                     ...category,
                     parentId: null,
                     productCount: 1,
                  })),
                  entries
               )}
               ariaLabel={t('preview')}
            />
         </section>
         {result && (
            <p role={result === 'error' ? 'alert' : 'status'}>{t(result)}</p>
         )}
         <div className="flex flex-wrap gap-3">
            <Button
               type="button"
               disabled={saving || !valid}
               onClick={() => {
                  void save()
               }}
            >
               {saving ? t('saving') : t('save')}
            </Button>
            <Button
               type="button"
               variant="outline"
               disabled={saving}
               onClick={() => {
                  setEntries(
                     categories.map((category) => ({
                        categoryId: category.id,
                        icon: null,
                        visible: true,
                        sortOrder: category.sortOrder,
                     }))
                  )
                  setResult(null)
               }}
            >
               {t('reset')}
            </Button>
         </div>
      </div>
   )
}

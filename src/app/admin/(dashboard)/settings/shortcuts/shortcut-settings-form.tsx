'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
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
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   SHORTCUT_ICONS,
   type ShortcutSetting,
   buildHomeShortcuts,
   shortcutSettingsSchema,
} from '@/lib/home-shortcuts'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

const API_ADMIN_SETTINGS_SHORTCUTS = '/api/admin/settings/shortcuts' as const
const HTTP_PUT_METHOD = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SAVE_FAILED_2 = 'SAVE_FAILED' as const
const SAVED = 'saved' as const
const ERROR = 'error' as const
const AUTO = 'auto' as const
const ALERT = 'alert' as const
const STATUS = 'status' as const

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
   const dirty = JSON.stringify(entries) !== JSON.stringify(serverEntries)
   const valid = shortcutSettingsSchema.safeParse(entries).success

   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   useUnsavedChangesGuard(dirty, settingsT('leaveWithoutSavingConfirm'))

   function update(id: string, change: Partial<ShortcutSetting>) {
      setEntries((current) =>
         current.map((entry) =>
            entry.categoryId === id ? { ...entry, ...change } : entry
         )
      )
      setResult(null)
   }

   async function save() {
      /* Enter in an order field submits the form from the editing step;
         the save button's own gating has to hold there too. */
      if (!valid || !dirty || saving) return
      setSaving(true)
      setResult(null)
      try {
         const response = await fetch(API_ADMIN_SETTINGS_SHORTCUTS, {
            method: HTTP_PUT_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(
               entries.filter(
                  (entry, index) =>
                     entry.icon !== null ||
                     !entry.visible ||
                     entry.sortOrder !== categories[index].sortOrder
               )
            ),
         })
         if (!response.ok) throw new Error(SAVE_FAILED_2)
         setResult(SAVED)
         router.refresh()
      } catch {
         setResult(ERROR)
      } finally {
         setSaving(false)
      }
   }

   return (
      <form
         className="space-y-6"
         onSubmit={(event) => {
            event.preventDefault()
            void save()
         }}
      >
         <AdminWizard
            editMode
            loading={saving}
            submitDisabled={!valid || !dirty}
            submitLabel={saving ? t('saving') : t('save')}
            steps={[
               {
                  id: 'structure',
                  label: wizardT('structure'),
                  validate: () => valid,
                  hasError: !valid,
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        <p className="text-sm text-muted-foreground">
                           {t('eligibility')}
                        </p>
                        {categories.length === 0 && <p>{t('empty')}</p>}
                        <div className="space-y-3">
                           {categories.map((category, index) => {
                              const entry =
                                 entries.find(
                                    (current) =>
                                       current.categoryId === category.id
                                 ) ?? serverEntries[index]
                              const formatTOrderCategoryTitle = () => {
                                 const formatted =
                                    `${t('order')} ${category.title}` as const
                                 return formatted
                              }
                              const formatTIconCategoryTitle = () => {
                                 const formatted =
                                    `${t('icon')} ${category.title}` as const
                                 return formatted
                              }
                              return (
                                 <fieldset
                                    key={category.id}
                                    disabled={saving}
                                    className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3"
                                 >
                                    <legend className="px-2 font-medium">
                                       {category.title}
                                    </legend>
                                    <label className="flex items-center gap-2">
                                       <Checkbox
                                          checked={entry.visible}
                                          onCheckedChange={(checked) => {
                                             update(category.id, {
                                                visible: checked === true,
                                             })
                                          }}
                                       />
                                       {t('visible')}
                                    </label>
                                    <label className="space-y-2">
                                       <span>{t('order')}</span>
                                       <Input
                                          aria-label={formatTOrderCategoryTitle()}
                                          type="number"
                                          min={0}
                                          max={100_000}
                                          value={entry.sortOrder}
                                          onChange={(event) => {
                                             update(category.id, {
                                                sortOrder: Number(
                                                   event.target.value
                                                ),
                                             })
                                          }}
                                       />
                                    </label>
                                    <div className="space-y-2">
                                       <span>{t('icon')}</span>
                                       <Select
                                          value={entry.icon ?? AUTO}
                                          disabled={saving}
                                          onValueChange={(value) => {
                                             update(category.id, {
                                                icon:
                                                   value === AUTO
                                                      ? null
                                                      : (value as NonNullable<
                                                           ShortcutSetting['icon']
                                                        >),
                                             })
                                          }}
                                       >
                                          <SelectTrigger
                                             aria-label={formatTIconCategoryTitle()}
                                          >
                                             <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                             <SelectItem value="auto">
                                                {t('auto')}
                                             </SelectItem>
                                             {SHORTCUT_ICONS.map((icon) => {
                                                const formatIconsIcon = () => {
                                                   const formatted =
                                                      `icons.${icon}` as const
                                                   return formatted
                                                }
                                                return (
                                                   <SelectItem
                                                      key={icon}
                                                      value={icon}
                                                   >
                                                      {t(formatIconsIcon())}
                                                   </SelectItem>
                                                )
                                             })}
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
                     </div>
                  ),
               },
               {
                  id: 'review',
                  label: wizardT('review'),
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        <p className="text-sm text-muted-foreground">
                           {wizardT('checkBeforeSave')}
                        </p>
                        <section
                           className="space-y-3 rounded-xl border bg-card p-4"
                           aria-label={t('preview')}
                        >
                           <h2 className="font-medium">{t('preview')}</h2>
                           <p className="text-sm text-muted-foreground">
                              {t('previewNote')}
                           </p>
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
                        {!valid && (
                           <p role="alert" className="text-sm text-destructive">
                              {t('invalid')}
                           </p>
                        )}
                     </div>
                  ),
               },
            ]}
         />
         {result && <p role={result === ERROR ? ALERT : STATUS}>{t(result)}</p>}
         {/* Reset edits the entries, so it stays reachable on the editing
            step instead of hiding behind the review. */}
         <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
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
            {dirty ? (
               <span className="text-xs text-muted-foreground">
                  {t('unsaved')}
               </span>
            ) : null}
         </div>
      </form>
   )
}

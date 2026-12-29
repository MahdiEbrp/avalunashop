'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { Checkbox } from '@/components/admin/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSyncedState } from '@/hooks/use-synced-state'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import type { CategoryMenuSetting } from '@/lib/category-menu'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

const API_ADMIN_SETTINGS_CATEGORY_MENU_PATH =
   '/api/admin/settings/category-menu' as const
const CONTRACT_PUT = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const CODE_SAVE_FAILED = 'SAVE_FAILED' as const
const CONTRACT_SAVED = 'saved' as const
const STATUS_ERROR = 'error' as const
const CONTRACT_ALERT = 'alert' as const
const CONTRACT_STATUS = 'status' as const
const CONTRACT_SAVING = 'saving' as const
const CONTRACT_SAVE = 'save' as const
const LEAVE_WITHOUT_SAVING_CONFIRM = 'leaveWithoutSavingConfirm' as const
const STEP_STRUCTURE = 'structure' as const
const STEP_REVIEW = 'review' as const
const CONTRACT_VISIBLE = 'visible' as const
const CONTRACT_ORDER = 'order' as const
const CONTRACT_HIDDEN = 'hidden' as const
const CONTRACT_CHECK_BEFORE_SAVE = 'checkBeforeSave' as const
const CONTRACT_LIST_SEPARATOR = 'listSeparator' as const
const CONTRACT_LABEL_SEPARATOR = 'labelSeparator' as const
const MAX_SORT_ORDER = 100_000

export function CategoryMenuForm({
   categories,
   initialSettings,
}: Readonly<{
   categories: { id: string; title: string; sortOrder: number }[]
   initialSettings: CategoryMenuSetting[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminCategoryMenu)
   const router = useRouter()
   const source = useMemo(
      () =>
         categories.map(
            (category) =>
               initialSettings.find(
                  (row) => row.categoryId === category.id
               ) ?? {
                  categoryId: category.id,
                  showInMenu: true,
                  sortOrder: category.sortOrder,
               }
         ),
      [categories, initialSettings]
   )
   const [entries, setEntries] = useSyncedState(source)
   const [saving, setSaving] = useState(false)
   const [result, setResult] = useState<'saved' | 'error' | null>(null)
   const dirty = JSON.stringify(entries) !== JSON.stringify(source)

   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   useUnsavedChangesGuard(dirty, settingsT(LEAVE_WITHOUT_SAVING_CONFIRM))

   function change(id: string, patch: Partial<CategoryMenuSetting>) {
      setResult(null)
      setEntries((rows) =>
         rows.map((row) => (row.categoryId === id ? { ...row, ...patch } : row))
      )
   }
   async function save() {
      setSaving(true)
      setResult(null)
      try {
         const overrides = entries.filter(
            (row) =>
               !row.showInMenu ||
               row.sortOrder !==
                  categories.find((category) => category.id === row.categoryId)
                     ?.sortOrder
         )
         const response = await fetch(API_ADMIN_SETTINGS_CATEGORY_MENU_PATH, {
            method: CONTRACT_PUT,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(overrides),
         })
         if (!response.ok) throw new Error(CODE_SAVE_FAILED)
         setResult(CONTRACT_SAVED)
         router.refresh()
      } catch {
         setResult(STATUS_ERROR)
      } finally {
         setSaving(false)
      }
   }
   const reviewEntries = [...entries].toSorted(
      (a, b) => a.sortOrder - b.sortOrder
   )

   return (
      <form
         onSubmit={(event) => {
            event.preventDefault()
            void save()
         }}
         className="scroll-pb-24 space-y-4 pb-24"
      >
         <AdminWizard
            editMode
            loading={saving}
            submitDisabled={!dirty}
            submitLabel={t(saving ? CONTRACT_SAVING : CONTRACT_SAVE)}
            steps={[
               {
                  id: STEP_STRUCTURE,
                  label: wizardT(STEP_STRUCTURE),
                  validate: () =>
                     entries.every(
                        (entry) =>
                           Number.isInteger(entry.sortOrder) &&
                           entry.sortOrder >= 0 &&
                           entry.sortOrder <= MAX_SORT_ORDER
                     ),
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        {categories.map((category, index) => {
                           const entry =
                              entries.find(
                                 (row) => row.categoryId === category.id
                              ) ?? source[index]
                           return (
                              <fieldset
                                 key={category.id}
                                 disabled={saving}
                                 className="space-y-3 rounded-xl border bg-card p-4"
                              >
                                 <legend className="px-2 font-medium">
                                    {category.title}
                                 </legend>
                                 <label className="flex items-center gap-2">
                                    <Checkbox
                                       checked={entry.showInMenu}
                                       onCheckedChange={(value) => {
                                          change(category.id, {
                                             showInMenu: value === true,
                                          })
                                       }}
                                    />
                                    {t(CONTRACT_VISIBLE)}
                                 </label>
                                 <label className="block space-y-2">
                                    <span>{t(CONTRACT_ORDER)}</span>
                                    <Input
                                       type="number"
                                       min={0}
                                       max={MAX_SORT_ORDER}
                                       step={1}
                                       value={entry.sortOrder}
                                       onChange={(event) => {
                                          change(category.id, {
                                             sortOrder: Number(
                                                event.target.value
                                             ),
                                          })
                                       }}
                                    />
                                 </label>
                              </fieldset>
                           )
                        })}
                     </div>
                  ),
               },
               {
                  id: STEP_REVIEW,
                  label: wizardT(STEP_REVIEW),
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        <p className="text-sm text-muted-foreground">
                           {wizardT(CONTRACT_CHECK_BEFORE_SAVE)}
                        </p>
                        <ul className="grid grid-cols-1 gap-2 text-sm">
                           {reviewEntries.map((entry) => (
                              <li
                                 key={entry.categoryId}
                                 className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2"
                              >
                                 <span className="min-w-0 break-words font-medium">
                                    {categories.find(
                                       (category) =>
                                          category.id === entry.categoryId
                                    )?.title ?? entry.categoryId}
                                 </span>
                                 <span className="text-muted-foreground">
                                    {entry.showInMenu
                                       ? t(CONTRACT_VISIBLE)
                                       : wizardT(CONTRACT_HIDDEN)}
                                    {commonT(CONTRACT_LIST_SEPARATOR)}
                                    {t(CONTRACT_ORDER)}
                                    {commonT(CONTRACT_LABEL_SEPARATOR)}{' '}
                                    {entry.sortOrder}
                                 </span>
                              </li>
                           ))}
                        </ul>
                     </div>
                  ),
               },
            ]}
         />
         {result && (
            <p
               role={result === STATUS_ERROR ? CONTRACT_ALERT : CONTRACT_STATUS}
            >
               {t(result)}
            </p>
         )}
         {/* Reset edits the entries, so it stays reachable on the editing
            step instead of hiding behind the review. */}
         <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
            <Button
               type="button"
               variant="outline"
               disabled={saving}
               onClick={() => {
                  setResult(null)
                  setEntries(
                     categories.map((row) => ({
                        categoryId: row.id,
                        showInMenu: true,
                        sortOrder: row.sortOrder,
                     }))
                  )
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

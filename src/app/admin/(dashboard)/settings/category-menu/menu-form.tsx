'use client'

import { Checkbox } from '@/components/admin/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSyncedState } from '@/hooks/use-synced-state'
import type { CategoryMenuSetting } from '@/lib/category-menu'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

const BEFOREUNLOAD = 'beforeunload' as const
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

   useEffect(() => {
      if (!dirty) return
      const warn = (event: BeforeUnloadEvent) => {
         event.preventDefault()
      }
      globalThis.addEventListener(BEFOREUNLOAD, warn)
      return () => {
         globalThis.removeEventListener(BEFOREUNLOAD, warn)
      }
   }, [dirty])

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
   return (
      <form
         onSubmit={(event) => {
            event.preventDefault()
            void save()
         }}
         className="space-y-4"
      >
         {categories.map((category, index) => {
            const entry =
               entries.find((row) => row.categoryId === category.id) ??
               source[index]
            return (
               <fieldset
                  key={category.id}
                  disabled={saving}
                  className="space-y-3 rounded-xl border bg-card p-4"
               >
                  <legend className="px-2 font-medium">{category.title}</legend>
                  <label className="flex items-center gap-2">
                     <Checkbox
                        checked={entry.showInMenu}
                        onCheckedChange={(value) => {
                           change(category.id, { showInMenu: value === true })
                        }}
                     />
                     {t('visible')}
                  </label>
                  <label className="block space-y-2">
                     <span>{t('order')}</span>
                     <Input
                        type="number"
                        min={0}
                        max={100_000}
                        step={1}
                        value={entry.sortOrder}
                        onChange={(event) => {
                           change(category.id, {
                              sortOrder: Number(event.target.value),
                           })
                        }}
                     />
                  </label>
               </fieldset>
            )
         })}
         {result && (
            <p
               role={result === STATUS_ERROR ? CONTRACT_ALERT : CONTRACT_STATUS}
            >
               {t(result)}
            </p>
         )}
         <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
            <Button type="submit" disabled={saving || !dirty}>
               {t(saving ? CONTRACT_SAVING : CONTRACT_SAVE)}
            </Button>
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

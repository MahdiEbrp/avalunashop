'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useSyncedState } from '@/hooks/use-synced-state'
import type { CategoryMenuSetting } from '@/lib/category-menu'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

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
         const response = await fetch('/api/admin/settings/category-menu', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(overrides),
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
                        onCheckedChange={(value) => { change(category.id, { showInMenu: value === true }); }
                        }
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
                        onChange={(event) => { change(category.id, {
                              sortOrder: Number(event.target.value),
                           }); }
                        }
                     />
                  </label>
               </fieldset>
            )
         })}
         {result && (
            <p role={result === 'error' ? 'alert' : 'status'}>{t(result)}</p>
         )}
         <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={saving}>
               {t(saving ? 'saving' : 'save')}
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
         </div>
      </form>
   )
}

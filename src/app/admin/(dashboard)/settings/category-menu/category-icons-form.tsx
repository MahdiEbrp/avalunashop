'use client'

import { Button } from '@/components/admin/ui/button'
import { IconPicker } from '@/components/content/icon-picker'
import type { ContentDocument, ContentIconName } from '@/lib/content-schema'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

const API_ADMIN_SETTINGS_CONTENT = '/api/admin/settings/content' as const
const HTTP_PUT_METHOD = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const BEFOREUNLOAD = 'beforeunload' as const

interface CategoryIconChoice {
   id: string
   title: string
}

export function CategoryIconsForm({
   initialDocument,
   categories,
}: Readonly<{
   initialDocument: ContentDocument
   categories: CategoryIconChoice[]
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const [document, setDocument] = useState(initialDocument)
   const [saved, setSaved] = useState(initialDocument)
   const [saving, setSaving] = useState(false)
   const [message, setMessage] = useState('')
   const dirty =
      JSON.stringify(document.content.categoryIcons) !==
      JSON.stringify(saved.content.categoryIcons)

   useEffect(() => {
      if (!dirty) return
      const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); }
      globalThis.addEventListener(BEFOREUNLOAD, warn)
      return () => { globalThis.removeEventListener(BEFOREUNLOAD, warn); }
   }, [dirty])

   async function save() {
      setSaving(true)
      setMessage('')
      try {
         const response = await fetch(API_ADMIN_SETTINGS_CONTENT, {
            method: HTTP_PUT_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(document),
         })
         const payload = (await response.json()) as
            ContentDocument | { message?: string }
         if (!response.ok || !('content' in payload)) {
            throw new Error(
               'message' in payload && payload.message
                  ? payload.message
                  : t('errSaveFailed')
            )
         }
         setDocument(payload)
         setSaved(payload)
         setMessage(t('sectionSaved'))
      } catch {
         setMessage(t('errSaveFailed'))
      } finally {
         setSaving(false)
      }
   }

   function update(categoryId: string, icon: ContentIconName) {
      setDocument((current) => ({
         ...current,
         content: {
            ...current.content,
            categoryIcons: {
               ...current.content.categoryIcons,
               [categoryId]: icon,
            },
         },
      }))
      setMessage('')
   }

   return (
      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
         <div>
            <h2 className="font-semibold">{t('categoryIconsTitle')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
               {t('categoryIconsDescription')}
            </p>
         </div>
         <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((category) => (
               <label
                  key={category.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
               >
                  <span className="min-w-0 break-words">{category.title}</span>
                  <IconPicker
                     label={t('categoryIconLabel', {
                        category: category.title,
                     })}
                     value={
                        document.content.categoryIcons[category.id] ?? 'none'
                     }
                     onChange={(icon) => { update(category.id, icon); }}
                  />
               </label>
            ))}
         </div>
         {categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">
               {t('categoryIconsEmpty')}
            </p>
         ) : null}
         <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
            <Button
               type="button"
               disabled={!dirty || saving}
               onClick={() => void save()}
            >
               {saving ? t('saving') : t('saveSection')}
            </Button>
            {dirty ? (
               <span className="text-xs text-muted-foreground">
                  {t('unsavedChanges')}
               </span>
            ) : null}
            <span role="status" aria-live="polite">
               {message}
            </span>
         </div>
      </section>
   )
}

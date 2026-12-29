'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { ContentIcon } from '@/components/content/content-icon'
import { IconPicker } from '@/components/content/icon-picker'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import type { ContentDocument, ContentIconName } from '@/lib/content-schema'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

const API_ADMIN_SETTINGS_CONTENT = '/api/admin/settings/content' as const
const HTTP_PUT_METHOD = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const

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
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const [document, setDocument] = useState(initialDocument)
   const [saved, setSaved] = useState(initialDocument)
   const [saving, setSaving] = useState(false)
   const [message, setMessage] = useState('')
   const dirty =
      JSON.stringify(document.content.categoryIcons) !==
      JSON.stringify(saved.content.categoryIcons)

   useUnsavedChangesGuard(dirty, t('leaveWithoutSavingConfirm'))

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
         <form
            className="scroll-pb-24 space-y-4 pb-24"
            onSubmit={(event) => {
               event.preventDefault()
               void save()
            }}
         >
            <AdminWizard
               editMode
               loading={saving}
               submitDisabled={!dirty}
               submitLabel={saving ? t('saving') : t('saveCategoryIcons')}
               steps={[
                  {
                     id: 'display',
                     label: wizardT('display'),
                     content: (
                        <div className="grid grid-cols-1 gap-3">
                           <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {categories.map((category) => (
                                 <label
                                    key={category.id}
                                    className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                                 >
                                    <span className="min-w-0 break-words">
                                       {category.title}
                                    </span>
                                    <IconPicker
                                       label={t('categoryIconLabel', {
                                          category: category.title,
                                       })}
                                       value={
                                          document.content.categoryIcons[
                                             category.id
                                          ] ?? 'none'
                                       }
                                       onChange={(icon) => {
                                          update(category.id, icon)
                                       }}
                                    />
                                 </label>
                              ))}
                           </div>
                           {categories.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                 {t('categoryIconsEmpty')}
                              </p>
                           ) : null}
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
                           {categories.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                 {t('categoryIconsEmpty')}
                              </p>
                           ) : (
                              <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                                 {categories.map((category) => {
                                    const icon =
                                       document.content.categoryIcons[
                                          category.id
                                       ] ?? 'none'
                                    return (
                                       <li
                                          key={category.id}
                                          className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/50 px-3 py-2"
                                       >
                                          <ContentIcon name={icon} />
                                          <span className="min-w-0 break-words font-medium">
                                             {category.title}
                                          </span>
                                          {icon === 'none' ? (
                                             <span className="text-muted-foreground">
                                                {wizardT('notSet')}
                                             </span>
                                          ) : null}
                                       </li>
                                    )
                                 })}
                              </ul>
                           )}
                        </div>
                     ),
                  },
               ]}
            />
            <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
               {dirty ? (
                  <span className="text-xs text-muted-foreground">
                     {t('unsavedChanges')}
                  </span>
               ) : null}
               <span role="status" aria-live="polite">
                  {message}
               </span>
            </div>
         </form>
      </section>
   )
}

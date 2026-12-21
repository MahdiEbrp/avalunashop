'use client'

import { Button } from '@/components/admin/ui/button'
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/admin/ui/dialog'
import { Input } from '@/components/admin/ui/input'
import { Label } from '@/components/admin/ui/label'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

import { type ParentOption, ParentPicker } from './parent-picker'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CATEGORIES = 'adminCategories' as const
const PAIR_COUNT = 2
const TITLE_TOO_SHORT_TOAST = 'titleTooShortToast' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_CONFLICT_STATUS = 409
const DUPLICATE_TOAST = 'duplicateToast' as const
const PATCH_FAILED = 'PATCH failed' as const
const SAVED_TOAST = 'savedToast' as const
const SAVE_FAILED_TOAST = 'saveFailedToast' as const
const QUICK_EDIT_TITLE = 'quickEditTitle' as const
const QUICK_EDIT_DESC = 'quickEditDesc' as const
const TITLE_LABEL = 'titleLabel' as const
const DESCRIPTION_LABEL = 'descriptionLabel' as const
const CANCEL = 'cancel' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const

const categoriesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CATEGORIES,
})

export interface QuickEditTarget {
   id: string
   title: string
   description: string | null
   parentId: string | null
}

interface QuickEditDialogProps {
   categories?: ParentOption[]
   target: QuickEditTarget | null
   onOpenChange: (open: boolean) => void
   onSaved: () => void
}

/** Inline rename / re-parent dialog used from the tree and the child form. */
export function QuickEditDialog({
   categories = [],
   target,
   onOpenChange,
   onSaved,
}: Readonly<QuickEditDialogProps>) {
   const open = target !== null
   const [title, setTitle] = useState(target?.title ?? '')
   const [description, setDescription] = useState(target?.description ?? '')
   const [parentId, setParentId] = useState(target?.parentId ?? null)
   const [saving, setSaving] = useState(false)
   const [loadedFor, setLoadedFor] = useState<string | null>(null)

   /* Re-seed the controlled fields when a different node is opened. */
   if (open && target && target.id !== loadedFor) {
      setTitle(target.title)
      setDescription(target.description ?? '')
      setParentId(target.parentId)
      setLoadedFor(target.id)
   }

   const onSave = async () => {
      /* v8 ignore next -- the dialog only renders its controls while a target is open */
      if (!target) return
      const trimmed = title.trim()
      if (trimmed.length < PAIR_COUNT) {
         toast.error(categoriesT(TITLE_TOO_SHORT_TOAST))
         return
      }
      try {
         setSaving(true)
         const formatApiAdminCategoriesTargetId = () => {
            const formatted = `/api/admin/categories/${target.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminCategoriesTargetId(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               title: trimmed,
               parentId,
               description: description.trim() || null,
            }),
         })
         if (!response.ok) {
            if (response.status === HTTP_CONFLICT_STATUS) {
               toast.error(categoriesT(DUPLICATE_TOAST))
               return
            }
            throw new Error(PATCH_FAILED)
         }
         toast.success(categoriesT(SAVED_TOAST))
         onOpenChange(false)
         onSaved()
      } catch {
         toast.error(categoriesT(SAVE_FAILED_TOAST))
      } finally {
         setSaving(false)
      }
   }

   return (
      <Dialog open={open} onOpenChange={onOpenChange}>
         <DialogContent className="max-w-md">
            <DialogHeader>
               <DialogTitle>{categoriesT(QUICK_EDIT_TITLE)}</DialogTitle>
               <DialogDescription>
                  {categoriesT(QUICK_EDIT_DESC)}
               </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
               <div className="space-y-1.5">
                  <Label htmlFor="quick-title">
                     {categoriesT(TITLE_LABEL)}
                  </Label>
                  <Input
                     id="quick-title"
                     value={title}
                     disabled={saving}
                     onChange={(event) => {
                        setTitle(event.target.value)
                     }}
                  />
               </div>
               <div className="space-y-1.5">
                  <Label htmlFor="quick-description">
                     {categoriesT(DESCRIPTION_LABEL)}
                  </Label>
                  <Input
                     id="quick-description"
                     value={description}
                     disabled={saving}
                     onChange={(event) => {
                        setDescription(event.target.value)
                     }}
                  />
               </div>
            </div>
            <ParentPicker
               categories={categories}
               value={parentId}
               onChange={setParentId}
               disabled={saving}
               excludeId={target?.id}
            />
            <DialogFooter className="gap-2">
               <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => {
                     onOpenChange(false)
                  }}
               >
                  {categoriesT(CANCEL)}
               </Button>
               <Button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                     void onSave()
                  }}
               >
                  {saving ? categoriesT(SAVING) : categoriesT(SAVE_CHANGES)}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   )
}

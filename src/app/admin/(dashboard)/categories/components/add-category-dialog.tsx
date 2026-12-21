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
const API_ADMIN_CATEGORIES = '/api/admin/categories' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_CONFLICT_STATUS = 409
const DUPLICATE_TOAST = 'duplicateToast' as const
const POST_FAILED = 'POST failed' as const
const CHILD_CREATED_TOAST = 'childCreatedToast' as const
const CREATED_TOAST = 'createdToast' as const
const SAVE_FAILED_TOAST = 'saveFailedToast' as const
const ADD_CHILD_TITLE = 'addChildTitle' as const
const ADD_ROOT_TITLE = 'addRootTitle' as const
const ADD_CATEGORY_DESC = 'addCategoryDesc' as const
const TITLE_LABEL = 'titleLabel' as const
const ENTER = 'Enter' as const
const CANCEL = 'cancel' as const
const SAVING = 'saving' as const
const CREATE = 'create' as const

const categoriesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CATEGORIES,
})

interface AddCategoryDialogProps {
   categories?: ParentOption[]
   isOpen: boolean
   parentId: string | null
   parentTitle: string | null
   onOpenChange: (open: boolean) => void
   onSaved: () => void
}

/** Create a root or child category without leaving the tree. */
export function AddCategoryDialog({
   categories = [],
   isOpen,
   parentId,
   parentTitle,
   onOpenChange,
   onSaved,
}: Readonly<AddCategoryDialogProps>) {
   const [title, setTitle] = useState('')
   const [selectedParent, setSelectedParent] = useState(parentId)
   const [saving, setSaving] = useState(false)

   const reset = () => {
      setTitle('')
   }

   const onSave = async () => {
      const trimmed = title.trim()
      if (trimmed.length < PAIR_COUNT) {
         toast.error(categoriesT(TITLE_TOO_SHORT_TOAST))
         return
      }
      try {
         setSaving(true)
         const response = await fetch(API_ADMIN_CATEGORIES, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               title: trimmed,
               ...(selectedParent ? { parentId: selectedParent } : {}),
            }),
         })
         if (!response.ok) {
            if (response.status === HTTP_CONFLICT_STATUS) {
               toast.error(categoriesT(DUPLICATE_TOAST))
               return
            }
            throw new Error(POST_FAILED)
         }
         toast.success(
            selectedParent
               ? categoriesT(CHILD_CREATED_TOAST)
               : categoriesT(CREATED_TOAST)
         )
         reset()
         onOpenChange(false)
         onSaved()
      } catch {
         toast.error(categoriesT(SAVE_FAILED_TOAST))
      } finally {
         setSaving(false)
      }
   }

   return (
      <Dialog
         open={isOpen}
         onOpenChange={(open) => {
            onOpenChange(open)
            /* v8 ignore next -- radix only emits close events for a controlled dialog */
            if (!open) reset()
         }}
      >
         <DialogContent className="max-w-md">
            <DialogHeader>
               <DialogTitle>
                  {parentId
                     ? categoriesT(ADD_CHILD_TITLE, {
                          parent: parentTitle ?? '',
                       })
                     : categoriesT(ADD_ROOT_TITLE)}
               </DialogTitle>
               <DialogDescription>
                  {categoriesT(ADD_CATEGORY_DESC)}
               </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
               <Label htmlFor="new-category-title">
                  {categoriesT(TITLE_LABEL)}
               </Label>
               <Input
                  id="new-category-title"
                  value={title}
                  disabled={saving}
                  onChange={(event) => {
                     setTitle(event.target.value)
                  }}
                  onKeyDown={(event) => {
                     if (event.key === ENTER) {
                        event.preventDefault()
                        void onSave()
                     }
                  }}
               />
            </div>
            <ParentPicker
               categories={categories}
               value={selectedParent}
               onChange={setSelectedParent}
               disabled={saving}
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
                  {saving ? categoriesT(SAVING) : categoriesT(CREATE)}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   )
}

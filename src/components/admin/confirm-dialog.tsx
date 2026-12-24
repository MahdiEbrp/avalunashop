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
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import * as React from 'react'

const CONTRACT_DANGER = 'danger' as const
const CONTRACT_DESTRUCTIVE = 'destructive' as const
const DEFAULT_VARIANT = 'default' as const

interface ConfirmDialogProps {
   open: boolean
   onOpenChange: (open: boolean) => void
   title: string
   description: string
   /**
    * The verb on the red button. It must name the action — "حذف روش ارسال",
    * not "تأیید" — because the whole point of this dialog is that the user can
    * read what they are about to do without re-reading the page behind it.
    */
   confirmLabel: string
   cancelLabel?: string
   onConfirm: () => void
   loading?: boolean
   /** `danger` for anything destructive; `default` for a soft confirm (logout). */
   tone?: 'danger' | 'default'
}

/**
 * One confirmation dialog for the whole admin.
 *
 * It replaces `confirm()`, which is unstyled, untranslatable, blocks the main
 * thread and cannot be reached by the app's focus ring. A native confirm also
 * cannot say *what* is being deleted, which is exactly what the user needs to
 * know.
 */
export function ConfirmDialog({
   open,
   onOpenChange,
   title,
   description,
   confirmLabel,
   cancelLabel,
   onConfirm,
   loading = false,
   tone = CONTRACT_DANGER,
}: Readonly<ConfirmDialogProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)

   return (
      <Dialog open={open} onOpenChange={onOpenChange}>
         <DialogContent className="max-w-md">
            <DialogHeader>
               <DialogTitle>{title}</DialogTitle>
               <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
               <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                     onOpenChange(false)
                  }}
                  disabled={loading}
               >
                  {cancelLabel ?? t('cancel')}
               </Button>
               <Button
                  type="button"
                  variant={
                     tone === CONTRACT_DANGER
                        ? CONTRACT_DESTRUCTIVE
                        : DEFAULT_VARIANT
                  }
                  onClick={onConfirm}
                  loading={loading}
                  loadingLabel={confirmLabel}
               >
                  {confirmLabel}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   )
}

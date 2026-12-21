'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Button } from '@/components/admin/ui/button'
import { Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

export function ProductDeleteAction({ id }: Readonly<{ id: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [open, setOpen] = useState(false)
   const [loading, setLoading] = useState(false)
   const remove = async () => {
      setLoading(true)
      try {
         const response = await fetch(`/api/admin/products/${id}?permanent=1`, {
            method: 'DELETE',
         })
         if (response.status === 409) {
            toast.error(t('deleteHasOrders'))
            return
         }
         if (!response.ok) throw new Error('DELETE_FAILED')
         toast.success(t('deletedToast'))
         setOpen(false)
         router.refresh()
      } catch {
         toast.error(commonT('genericError'))
      } finally {
         setLoading(false)
      }
   }
   return (
      <>
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('permanentDelete')}
            title={t('permanentDelete')}
            onClick={() => {
               setOpen(true)
            }}
         >
            <Trash className="size-4 text-destructive" aria-hidden />
         </Button>
         <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title={t('permanentDelete')}
            description={t('permanentDeleteDescription')}
            confirmLabel={t('permanentDelete')}
            loading={loading}
            onConfirm={() => {
               void remove()
            }}
         />
      </>
   )
}

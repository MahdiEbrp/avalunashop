'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Button } from '@/components/admin/ui/button'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const HTTP_DELETE_METHOD = 'DELETE' as const
const HTTP_CONFLICT_STATUS = 409
const DELETE_FAILED_2 = 'DELETE_FAILED' as const
const GENERIC_ERROR = 'genericError' as const

export function ProductDeleteAction({ id }: Readonly<{ id: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [open, setOpen] = useState(false)
   const [loading, setLoading] = useState(false)
   const remove = async () => {
      setLoading(true)
      try {
         const formatApiAdminProductsIdPermanent_1 = () => {
            const formatted = `/api/admin/products/${id}?permanent=1` as const
            return formatted
         }
         const response = await fetch(formatApiAdminProductsIdPermanent_1(), {
            method: HTTP_DELETE_METHOD,
         })
         if (response.status === HTTP_CONFLICT_STATUS) {
            toast.error(t('deleteHasOrders'))
            return
         }
         if (!response.ok) throw new Error(DELETE_FAILED_2)
         toast.success(t('deletedToast'))
         setOpen(false)
         router.refresh()
      } catch {
         toast.error(commonT(GENERIC_ERROR))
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

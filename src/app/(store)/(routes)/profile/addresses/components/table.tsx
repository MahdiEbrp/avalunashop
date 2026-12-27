'use client'

import { AlertModal } from '@/components/modals/alert-modal'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import type { TableFeatures } from '@/lib/table-features'
import messages from '@/message/fa.json'
import { type ColumnDef } from '@tanstack/react-table'
import { EditIcon, TrashIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const PERSIAN_LOCALE = 'fa' as const
const PROFILE = 'profile' as const
const COL_CITY = 'colCity' as const
const COL_ADDRESS = 'colAddress' as const
const COL_PHONE = 'colPhone' as const
const COL_POSTAL = 'colPostal' as const

export interface AddressColumn {
   id: string
   address: string
   city: string
   phone: string
   postal: string
}

const profileT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: PROFILE,
})

export function addressColumns(
   onDelete: (id: string) => void
): ColumnDef<TableFeatures, AddressColumn>[] {
   return [
      {
         accessorKey: 'city',
         header: profileT(COL_CITY),
      },
      {
         accessorKey: 'address',
         header: profileT(COL_ADDRESS),
      },
      {
         accessorKey: 'phone',
         header: profileT(COL_PHONE),
      },
      {
         accessorKey: 'postal',
         header: profileT(COL_POSTAL),
      },
      {
         id: 'actions',
         cell: ({ row }) => {
            const formatProfileAddressesRowOriginalId = () => {
               const formatted =
                  `/profile/addresses/${row.original.id}` as const
               return formatted
            }
            return (
               <span className="flex gap-2">
                  <Button size="icon" variant="outline" asChild>
                     <Link
                        href={formatProfileAddressesRowOriginalId()}
                        aria-label={profileT('editAddressTitle')}
                     >
                        <EditIcon className="h-4" />
                     </Link>
                  </Button>
                  <Button
                     size="icon"
                     variant="outline"
                     aria-label={profileT('deleteAddress')}
                     onClick={() => {
                        onDelete(row.original.id)
                     }}
                  >
                     <TrashIcon className="h-4 text-destructive" />
                  </Button>
               </span>
            )
         },
      },
   ]
}

const ignoreDelete = () => {
   /* Static columns for imports that render without a delete handler. */
}
export const columns = addressColumns(ignoreDelete)

interface AddressTableProps {
   data: AddressColumn[]
   onDeleted?: (id: string) => void
}

export const AddressTable: React.FC<AddressTableProps> = ({
   data,
   onDeleted,
}) => {
   const [confirmId, setConfirmId] = useState<string | null>(null)
   const [deleting, setDeleting] = useState(false)
   async function confirmDelete() {
      if (!confirmId) return
      try {
         setDeleting(true)
         const response = await fetch(
            `/api/addresses/${encodeURIComponent(confirmId)}`,
            { method: 'DELETE', cache: 'no-store' }
         )
         if (!response.ok) throw new Error('ADDRESS_DELETE_FAILED')
         onDeleted?.(confirmId)
         toast.success(profileT('addressDeleted'))
         setConfirmId(null)
      } catch {
         toast.error(profileT('addressDeleteFailed'))
      } finally {
         setDeleting(false)
      }
   }
   return (
      <>
         <AlertModal
            isOpen={confirmId !== null}
            onClose={() => {
               setConfirmId(null)
            }}
            onConfirm={() => {
               void confirmDelete()
            }}
            loading={deleting}
         />
         <DataTable
            searchKey="products"
            columns={addressColumns(setConfirmId)}
            data={data}
         />
      </>
   )
}

'use client'

import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import type { TableFeatures } from '@/lib/table-features'
import messages from '@/message/fa.json'
import { type ColumnDef } from '@tanstack/react-table'
import { EditIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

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

export const columns: ColumnDef<TableFeatures, AddressColumn>[] = [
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
            const formatted = `/profile/addresses/${row.original.id}` as const
            return formatted
         }
         return (
            <Button size="icon" variant="outline" asChild>
               <Link href={formatProfileAddressesRowOriginalId()}>
                  <EditIcon className="h-4" />
               </Link>
            </Button>
         )
      },
   },
]

interface AddressTableProps {
   data: AddressColumn[]
}

export const AddressTable: React.FC<AddressTableProps> = ({ data }) => {
   return <DataTable searchKey="products" columns={columns} data={data} />
}

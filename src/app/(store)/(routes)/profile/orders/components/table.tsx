'use client'

import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import type { TableFeatures } from '@/lib/table-features'
import messages from '@/message/fa.json'
import { type ColumnDef } from '@tanstack/react-table'
import { CheckCircle2Icon, ChevronLeftIcon, XCircleIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const PROFILE = 'profile' as const
const COL_ORDER_NUMBER = 'colOrderNumber' as const
const COL_CREATED_AT = 'colCreatedAt' as const
const COL_FINAL_AMOUNT = 'colFinalAmount' as const
const COL_PAYMENT = 'colPayment' as const
const CONFIRMED = 'confirmed' as const
const UNCONFIRMED = 'unconfirmed' as const
const VIEW_DETAILS = 'viewDetails' as const

export interface OrderColumn {
   id: string
   isPaid: boolean
   payable: string
   number: string
   createdAt: string
}

const profileT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: PROFILE,
})

export const columns: ColumnDef<TableFeatures, OrderColumn>[] = [
   {
      accessorKey: 'number',
      header: profileT(COL_ORDER_NUMBER),
   },
   {
      accessorKey: 'createdAt',
      header: profileT(COL_CREATED_AT),
   },
   {
      accessorKey: 'payable',
      header: profileT(COL_FINAL_AMOUNT),
   },
   {
      accessorKey: 'isPaid',
      header: profileT(COL_PAYMENT),
      cell: (props) =>
         props.cell.getValue() ? (
            <span className="inline-flex items-center gap-1 text-success">
               <CheckCircle2Icon className="h-4 w-4" /> {profileT(CONFIRMED)}
            </span>
         ) : (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
               <XCircleIcon className="h-4 w-4" /> {profileT(UNCONFIRMED)}
            </span>
         ),
   },
   {
      id: 'actions',
      cell: ({ row }) => {
         const formatProfileOrdersRowOriginalId = () => {
            const formatted = `/profile/orders/${row.original.id}` as const
            return formatted
         }
         return (
            <Button size="sm" variant="outline" asChild>
               <Link href={formatProfileOrdersRowOriginalId()}>
                  {profileT(VIEW_DETAILS)}
                  <ChevronLeftIcon className="ms-1 h-4 w-4" />
               </Link>
            </Button>
         )
      },
   },
]

interface OrdersTableProps {
   data: OrderColumn[]
}

export const OrdersTable: React.FC<OrdersTableProps> = ({ data }) => {
   return <DataTable searchKey="number" columns={columns} data={data} />
}

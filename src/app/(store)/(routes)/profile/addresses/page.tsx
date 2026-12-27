'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { PlusIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { UserCombobox } from '../components/switcher'
import type { AddressColumn } from './components/table'
import { AddressTable } from './components/table'

const ADDRESSES_API_PATH = '/api/addresses'

export default function AddressesPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const { authenticated } = useAuthenticated()
   const [addresses, setAddresses] = useState<AddressRow[] | null>(null)
   const pathname = usePathname()

   useEffect(() => {
      async function getOrder() {
         try {
            const response = await fetch(ADDRESSES_API_PATH, {
               cache: FETCH_CACHE_NO_STORE,
            })

            const json = await response.json()
            setAddresses(json)
         } catch (error) {
            console.error({ error })
         }
      }

      if (authenticated) void getOrder()
   }, [authenticated])

   return (
      <div className="flex-col">
         <div className="flex-1 ">
            <div className="flex items-center justify-between">
               <UserCombobox initialValue={pathname} />
               <Button asChild>
                  <Link href="/profile/addresses/new">
                     <PlusIcon className="me-2 h-4" /> {t('addNewAddress')}
                  </Link>
               </Button>
            </div>
            {addresses ? (
               <AddressSection
                  addresses={addresses}
                  onDeleted={(id) => {
                     setAddresses(
                        (current: AddressRow[] | null) =>
                           current?.filter((entry) => entry.id !== id) ??
                           current
                     )
                  }}
               />
            ) : (
               <Card className="my-2">
                  <CardContent>
                     <div className="h-[20vh]">
                        <div className="h-full my-4 flex items-center justify-center">
                           <Loader />
                        </div>
                     </div>
                  </CardContent>
               </Card>
            )}
         </div>
      </div>
   )
}

interface AddressRow {
   id: string
   city: string
   address: string
   phone: string
   postalCode: string
}

function AddressSection({
   addresses,
   onDeleted,
}: Readonly<{ addresses: AddressRow[]; onDeleted?: (id: string) => void }>) {
   const formattedAddresses: AddressColumn[] = addresses.map(
      (address: AddressRow) => ({
         id: address.id,
         city: address.city,
         address: address.address,
         phone: address.phone,
         postal: address.postalCode,
      })
   )

   return <AddressTable data={formattedAddresses} onDeleted={onDeleted} />
}

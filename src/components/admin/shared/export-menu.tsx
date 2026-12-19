'use client'

import { Button } from '@/components/admin/ui/button'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DownloadIcon, FileSpreadsheetIcon, Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

export interface ExportMenuProps {
   count: number
   params: Record<string, string | undefined>
   /** API path that returns the filtered CSV file. */
   endpoint: string
   filename: string
   /** Already translated label, including the number of matching rows. */
   label: string
}

/** Consistent, localized export action for server-generated list files. */
export function ExportMenu({
   count,
   params,
   endpoint,
   filename,
   label,
}: Readonly<ExportMenuProps>) {
   const t = useTranslations('common')
   const [pending, setPending] = useState(false)
   const [error, setError] = useState(false)

   const downloadCsv = async () => {
      setError(false)
      setPending(true)
      try {
         const query = new URLSearchParams()
         for (const [key, value] of Object.entries(params)) {
            if (value && key !== 'page' && key !== 'per') query.set(key, value)
         }

         const response = await fetch(`${endpoint}?${query.toString()}`, {
            cache: 'no-store',
         })
         if (!response.ok) throw new Error('EXPORT_FAILED')

         const blob = await response.blob()
         const objectUrl = URL.createObjectURL(blob)
         const anchor = document.createElement('a')
         anchor.href = objectUrl
         anchor.download = filename
         document.body.append(anchor)
         anchor.click()
         anchor.remove()
         globalThis.setTimeout(() => {
            URL.revokeObjectURL(objectUrl)
         }, 1000)
      } catch {
         setError(true)
      } finally {
         setPending(false)
      }
   }

   return (
      <div className="flex flex-wrap items-center gap-2">
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button
                  type="button"
                  variant="outline"
                  disabled={pending || count === 0}
                  aria-label={label}
               >
                  {pending ? (
                     <Loader2Icon
                        className="me-2 size-4 animate-spin"
                        aria-hidden="true"
                     />
                  ) : (
                     <DownloadIcon className="me-2 size-4" aria-hidden="true" />
                  )}
                  {label}
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
               <DropdownMenuItem
                  disabled={pending}
                  onSelect={() => void downloadCsv()}
               >
                  <FileSpreadsheetIcon
                     className="me-2 size-4"
                     aria-hidden="true"
                  />
                  {t('exportCsvFile')}
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
         {error ? (
            <span role="alert" className="text-xs text-destructive">
               {t('exportFailed')}
            </span>
         ) : null}
      </div>
   )
}

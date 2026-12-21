'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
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

const formatLabelKeys = {
   xlsx: 'exportXlsxFile',
   'csv-semicolon': 'exportCsvSemicolonFile',
   csv: 'exportCsvCommaFile',
} as const

export interface ExportMenuProps {
   count: number
   params: Readonly<object>
   /** API path that returns the filtered CSV file. */
   endpoint: string
   filename: string
   /** Already translated label, including the number of matching rows. */
   label: string
   /** Older endpoints only serve comma CSV until migrated to the shared handler. */
   formats?: readonly ('xlsx' | 'csv-semicolon' | 'csv')[]
}

/** Consistent, localized export action for server-generated list files. */
export function ExportMenu({
   count,
   params,
   endpoint,
   filename,
   label,
   formats = ['csv'],
}: Readonly<ExportMenuProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   const [pending, setPending] = useState(false)
   const [error, setError] = useState(false)
   const [truncated, setTruncated] = useState(false)

   const download = async (format: 'xlsx' | 'csv-semicolon' | 'csv') => {
      setError(false)
      setTruncated(false)
      setPending(true)
      try {
         const query = new URLSearchParams()
         for (const [key, value] of Object.entries(params)) {
            if (
               typeof value === 'string' &&
               value &&
               key !== 'page' &&
               key !== 'per'
            ) {
               query.set(key, value)
            }
         }

         if (formats.length > 1) query.set('format', format)
         const response = await fetch(`${endpoint}?${query.toString()}`, {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error('EXPORT_FAILED')
         setTruncated(response.headers.get('X-Export-Truncated') === '1')

         const blob = await response.blob()
         const objectUrl = URL.createObjectURL(blob)
         const anchor = document.createElement('a')
         anchor.href = objectUrl
         anchor.download = `${filename.replace(/\.(csv|xlsx)$/i, '')}.${format === 'xlsx' ? 'xlsx' : 'csv'}`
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
               {formats.map((format) => (
                  <DropdownMenuItem
                     key={format}
                     disabled={pending}
                     onSelect={() => void download(format)}
                  >
                     <FileSpreadsheetIcon
                        className="me-2 size-4"
                        aria-hidden="true"
                     />
                     {t(
                        formats.length === 1
                           ? 'exportCsvFile'
                           : formatLabelKeys[format]
                     )}
                  </DropdownMenuItem>
               ))}
            </DropdownMenuContent>
         </DropdownMenu>
         {error ? (
            <span role="alert" className="text-xs text-destructive">
               {t('exportFailed')}
            </span>
         ) : null}
         {truncated && !error ? (
            <span role="status" className="text-xs text-muted-foreground">
               {t('exportTruncated')}
            </span>
         ) : null}
      </div>
   )
}

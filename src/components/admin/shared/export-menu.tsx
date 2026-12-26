'use client'

import { Button } from '@/components/admin/ui/button'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { DownloadIcon, FileSpreadsheetIcon, Loader2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

const XLSX = 'xlsx' as const
const CSV_CONST_FORMAT_FILENAME_REPL = 'csv' as const

const CSV_FORMATS_CSV = 'csv' as const
const PAGE = 'page' as const
const PER_KEY_PER = 'per' as const
const FORMAT = 'format' as const
const EXPORT_FAILED_2 = 'EXPORT_FAILED' as const
const X_EXPORT_TRUNCATED = 'X-Export-Truncated' as const
const EXPORT_TRUNCATED_HEADER_VALUE = '1' as const
const A_CONST_ANCHOR_DOCUMENT = 'a' as const
const MILLISECONDS_PER_SECOND = 1000
const EXPORT_CSV_FILE = 'exportCsvFile' as const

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
   formats = [CSV_FORMATS_CSV],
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
               key !== PAGE &&
               key !== PER_KEY_PER
            ) {
               query.set(key, value)
            }
         }

         if (formats.length > 1) query.set(FORMAT, format)
         const formatEndpointQueryToString = () => {
            const formatted = `${endpoint}?${query.toString()}` as const
            return formatted
         }
         const response = await fetch(formatEndpointQueryToString(), {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(EXPORT_FAILED_2)
         setTruncated(
            response.headers.get(X_EXPORT_TRUNCATED) ===
               EXPORT_TRUNCATED_HEADER_VALUE
         )

         const blob = await response.blob()
         const objectUrl = URL.createObjectURL(blob)
         const anchor = document.createElement(A_CONST_ANCHOR_DOCUMENT)
         anchor.href = objectUrl
         const formatFilenameReplaceCsvXlsxIFormatXlsxXlsxCsv = () => {
            const formatted =
               `${filename.replace(/\.(csv|xlsx)$/i, '')}.${format === XLSX ? XLSX : CSV_CONST_FORMAT_FILENAME_REPL}` as const
            return formatted
         }
         anchor.download = formatFilenameReplaceCsvXlsxIFormatXlsxXlsxCsv()
         document.body.append(anchor)
         anchor.click()
         anchor.remove()
         globalThis.setTimeout(() => {
            URL.revokeObjectURL(objectUrl)
         }, MILLISECONDS_PER_SECOND)
      } catch {
         setError(true)
      } finally {
         setPending(false)
      }
   }

   return (
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button
                  type="button"
                  variant="outline"
                  disabled={pending || count === 0}
                  aria-label={label}
                  className="max-w-full"
               >
                  {pending ? (
                     <Loader2Icon
                        className="me-2 size-4 animate-spin"
                        aria-hidden="true"
                     />
                  ) : (
                     <DownloadIcon className="me-2 size-4" aria-hidden="true" />
                  )}
                  <span className="min-w-0 truncate">{label}</span>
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
                           ? EXPORT_CSV_FILE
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

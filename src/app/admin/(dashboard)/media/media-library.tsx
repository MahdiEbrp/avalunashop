'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import ImageUpload from '@/components/admin/shared/image-upload'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { replaceCloudinaryImage } from '@/lib/cloudinary-replace'
import { toFaDigits } from '@/lib/dashboard-range'
import { isSafeMediaUrl } from '@/lib/media-url'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { uploadErrorMessage, uploadImageToBlob } from '@/lib/upload-blob'
import { isSafeVideoUrl } from '@/lib/video-media'
import hardcodeMessages from '@/message/fa.json'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import {
   ImageOff,
   ImagePlus,
   LoaderCircle,
   RefreshCw,
   Search,
   Trash2,
   X,
} from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const BYTES_PER_KIBIBYTE = 1024
const ALL = '__all__'
const NONE = '__none__'
const VIDEO = 'video/' as const
const SOURCE = 'source' as const
const STRING_IF_QUERY_VALUE_SET_Q = 'q' as const
const FOLDER = 'folder' as const
const MIN_BYTES = 'minBytes' as const
const CURSOR = 'cursor' as const
const BLOB = 'blob' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const FILE_TOO_LARGE_2 = 'FILE_TOO_LARGE' as const
const UNSUPPORTED_IMAGE_FORMAT_2 = 'UNSUPPORTED_IMAGE_FORMAT' as const
const MOVE = 'move' as const
const OTHER = 'other' as const
const API_ADMIN_MEDIA_BULK = '/api/admin/media/bulk' as const
const HTTP_POST_METHOD = 'POST' as const
const MEDIA_IN_USE_2 = 'MEDIA_IN_USE' as const
const API_ADMIN_MEDIA_PURGE = '/api/admin/media/purge' as const
const API_ADMIN_MEDIA_SYNC = '/api/admin/media/sync' as const
const BLOB_2 = 'Blob' as const
const CLOUDINARY = 'Cloudinary' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const HTTP_CONFLICT_STATUS = 409
const PURGE = 'purge' as const
const BULK_DELETE = 'bulk-delete' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const STRING_FORMATS_XLSX_CSV_S = 'csv' as const
const CLOUDINARY_2 = 'cloudinary' as const
const VERCEL_BLOB = 'Vercel Blob' as const
const IMAGE = 'image/' as const
const EMPTY_VALUE_MARKER = '—' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const REMOVE = 'remove' as const
const DELETE_2 = 'delete' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_media_media_library' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface MediaAsset {
   id: string
   provider: 'blob' | 'cloudinary'
   url: string
   pathname: string
   name: string
   alt: string | null
   folder: string | null
   mime: string
   width: number | null
   height: number | null
   uploadedAt: string
   size: number
   usageCount: number
   usage: MediaUsage[]
   deletedAt: string | null
}

interface MediaUsage {
   kind: string
   id: string
   label: string
   href: string
}
type Source = 'blob' | 'cloudinary'
type SourceFilter = Source | 'all'
const FOLDERS = [
   'product',
   'brand',
   'category',
   'banner',
   'blog',
   'content',
   'other',
]

interface ApiMediaAsset {
   id: string
   provider: string
   url: string
   pathname: string
   name: string
   alt: string | null
   folder: string | null
   mime: string
   width: number | null
   height: number | null
   uploadedAt?: string
   createdAt?: string | Date
   size?: number
   bytes?: number
   usageCount?: number
   usage?: MediaUsage[]
   deletedAt?: string | null
}

function fromApiAsset(asset: ApiMediaAsset): MediaAsset {
   return {
      id: asset.id,
      provider: asset.provider.toLowerCase() as Source,
      url: asset.url,
      pathname: asset.pathname,
      name: asset.name,
      alt: asset.alt,
      folder: asset.folder,
      mime: asset.mime,
      width: asset.width,
      height: asset.height,
      uploadedAt: String(asset.uploadedAt ?? asset.createdAt),
      size: asset.size ?? asset.bytes ?? 0,
      usageCount: asset.usageCount ?? asset.usage?.length ?? 0,
      usage: asset.usage ?? [],
      deletedAt: asset.deletedAt ?? null,
   }
}
const FOLDER_LABELS: Record<string, string> = {
   product: runtimeT('productLine101'),
   brand: runtimeT('brandLine102'),
   category: runtimeT('categoryLine103'),
   banner: runtimeT('bannerLine104'),
   blog: runtimeT('blogLine105'),
   content: runtimeT('contentLine106'),
   other: runtimeT('otherLine107'),
}

const USAGE_KIND_LABELS: Record<string, string> = {
   product: runtimeT('usageKindProduct'),
   variant: runtimeT('usageKindVariant'),
   category: runtimeT('usageKindCategory'),
   brand: runtimeT('usageKindBrand'),
   banner: runtimeT('usageKindBanner'),
   blog: runtimeT('usageKindBlog'),
   author: runtimeT('usageKindAuthor'),
   owner: runtimeT('usageKindOwner'),
   file: runtimeT('usageKindFile'),
   content: runtimeT('usageKindContent'),
}

function usageKindLabel(kind: string) {
   return USAGE_KIND_LABELS[kind] ?? kind
}

/* One formatter, Persian digits like the rest of the panel — sizes used
   to render Latin digits next to Persian labels. */
function formatBytes(bytes: number) {
   if (bytes < BYTES_PER_KIBIBYTE)
      return runtimeT('formatLine111', { value0: toFaDigits(bytes) })
   if (bytes < BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE)
      return runtimeT('formatLine112', {
         value0: toFaDigits(Math.round(bytes / BYTES_PER_KIBIBYTE)),
      })
   return runtimeT('formatLine113', {
      value0: toFaDigits(
         (bytes / (BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE)).toFixed(1)
      ),
   })
}

function MediaPreview({
   asset,
   sizes,
   className,
   controls = false,
}: Readonly<{
   asset: Pick<MediaAsset, 'url' | 'mime' | 'alt' | 'name'>
   sizes: string
   className: string
   controls?: boolean
}>) {
   if (asset.mime.startsWith(VIDEO)) {
      if (!isSafeVideoUrl(asset.url)) return null
      return (
         <video
            className={className}
            src={asset.url}
            controls={controls}
            muted={!controls}
            preload="metadata"
            aria-label={asset.alt ?? asset.name}
         >
            <track
               kind="captions"
               src="/media-empty-captions.vtt"
               srcLang="fa"
               label={runtimeT('labelLine142')}
            />
         </video>
      )
   }

   if (!isSafeMediaUrl(asset.url)) return null
   return (
      <Image
         unoptimized
         fill
         sizes={sizes}
         src={asset.url}
         alt={asset.alt ?? asset.name}
         className={className}
      />
   )
}

function MediaLibraryEmptyState({
   filtered,
   canUpload,
   onClear,
   onUpload,
}: Readonly<{
   filtered: boolean
   canUpload: boolean
   onClear: () => void
   onUpload: () => void
}>) {
   if (filtered) {
      return (
         <AdminEmptyState
            icon={ImageOff}
            variant="no-results"
            title={runtimeT('titleLine177')}
            action={
               <Button type="button" variant="outline" onClick={onClear}>
                  {runtimeT('textLine179')}
               </Button>
            }
         />
      )
   }
   return (
      <AdminEmptyState
         icon={ImageOff}
         title={runtimeT('titleLine189')}
         action={
            canUpload ? (
               <Button type="button" onClick={onUpload}>
                  {runtimeT('textLine192')}
               </Button>
            ) : null
         }
      />
   )
}

/** Import every page of one provider; null when a page request fails. */
async function syncProviderPages(target: Source): Promise<number | null> {
   let providerCursor: string | null = null
   let imported = 0
   for (let page = 0; page < 100; page += 1) {
      const response = await fetch(API_ADMIN_MEDIA_SYNC, {
         method: HTTP_POST_METHOD,
         headers: { 'content-type': JSON_CONTENT_TYPE },
         body: JSON.stringify({
            provider: target === BLOB ? BLOB_2 : CLOUDINARY,
            ...(providerCursor ? { cursor: providerCursor } : {}),
         }),
      })
      if (!response.ok) return null
      const result = (await response.json()) as {
         imported: number
         nextCursor: string | null
      }
      imported += result.imported
      providerCursor = result.nextCursor
      if (!providerCursor) break
   }
   return imported
}

function MediaUsageChips({
   asset,
}: Readonly<{ asset: Pick<MediaAsset, 'usage' | 'deletedAt'> }>) {
   return (
      <div className="flex flex-wrap gap-1">
         {asset.deletedAt && (
            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
               {runtimeT('deletedBadge')}
            </span>
         )}
         {asset.usage.length === 0 ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
               {runtimeT('usageUnused')}
            </span>
         ) : (
            <>
               {asset.usage.slice(0, 3).map((item) => (
                  <a
                     key={`${item.kind}:${item.id}`}
                     href={item.href}
                     className="max-w-full truncate rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                  >
                     {usageKindLabel(item.kind)}: {item.label}
                  </a>
               ))}
               {asset.usage.length > 3 && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                     +
                     {(asset.usage.length - 3).toLocaleString(
                        PERSIAN_REGION_LOCALE
                     )}
                  </span>
               )}
            </>
         )}
      </div>
   )
}

function HardDeleteDialog({
   asset,
   usage,
   open,
   confirmInUse,
   deleting,
   cancelLabel,
   onConfirmInUseChange,
   onClose,
   onConfirm,
}: Readonly<{
   asset: MediaAsset
   usage: MediaUsage[]
   open: boolean
   confirmInUse: boolean
   deleting: boolean
   cancelLabel: string
   onConfirmInUseChange: (value: boolean) => void
   onClose: () => void
   onConfirm: () => void
}>) {
   return (
      <DialogPrimitive.Root
         open={open}
         onOpenChange={(next) => {
            if (!next && !deleting) onClose()
         }}
      >
         <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <DialogPrimitive.Content
               aria-describedby={undefined}
               className="fixed start-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl bg-background p-5 shadow-xl"
            >
               <DialogPrimitive.Title className="text-lg font-semibold">
                  {runtimeT('hardDeleteTitle', { value0: asset.name })}
               </DialogPrimitive.Title>
               <p className="text-sm text-muted-foreground">
                  {runtimeT('hardDeleteDescription', {
                     value0: asset.provider === BLOB ? VERCEL_BLOB : CLOUDINARY,
                  })}
               </p>
               {usage.length > 0 && (
                  <div className="space-y-3 rounded-lg bg-destructive/10 p-3 text-sm">
                     <p className="font-medium text-destructive">
                        {runtimeT('hardDeleteInUseWarning')}
                     </p>
                     <ul className="space-y-1">
                        {usage.map((item) => (
                           <li key={`${item.kind}:${item.id}`}>
                              <a
                                 className="text-primary underline"
                                 href={item.href}
                              >
                                 {usageKindLabel(item.kind)}: {item.label}
                              </a>
                           </li>
                        ))}
                     </ul>
                     <label className="flex items-center gap-2 font-medium">
                        <ControlInput
                           type="checkbox"
                           checked={confirmInUse}
                           onChange={(event) => {
                              onConfirmInUseChange(event.target.checked)
                           }}
                        />
                        {runtimeT('hardDeleteConfirmInUse')}
                     </label>
                  </div>
               )}
               <div className="flex justify-end gap-2">
                  <Button
                     type="button"
                     variant="outline"
                     disabled={deleting}
                     onClick={onClose}
                  >
                     {cancelLabel}
                  </Button>
                  <Button
                     type="button"
                     variant="destructive"
                     disabled={deleting || (usage.length > 0 && !confirmInUse)}
                     onClick={onConfirm}
                  >
                     {deleting && (
                        <LoaderCircle className="me-2 h-4 w-4 animate-spin" />
                     )}
                     {runtimeT('hardDeleteConfirm')}
                  </Button>
               </div>
            </DialogPrimitive.Content>
         </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
   )
}

function confirmationFor(
   action: 'bulk-delete' | 'purge' | 'remove' | null,
   selectedCount: number
) {
   switch (action) {
      case PURGE: {
         return {
            title: runtimeT('titleLine610'),
            description: runtimeT('descriptionLine612'),
            label: runtimeT('titleLine610'),
         }
      }
      case BULK_DELETE: {
         return {
            title: runtimeT('titleLine618'),
            description: runtimeT('descriptionLine619', {
               value0: selectedCount,
            }),
            label: runtimeT('labelLine620'),
         }
      }
      default: {
         return {
            title: runtimeT('titleLine618'),
            description: runtimeT('descriptionLine626'),
            label: runtimeT('labelLine620'),
         }
      }
   }
}

function resolveUploadSource(
   source: SourceFilter,
   sources: Source[]
): Source | '' {
   if (source !== 'all') return source
   if (sources.includes(BLOB)) return BLOB
   return sources[0] ?? ''
}

export function MediaLibrary({
   canWrite,
   canDelete,
}: Readonly<{ canWrite: boolean; canDelete: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   const [sources, setSources] = useState<Source[]>([])
   /* The explorer opens on every indexed file, whichever store holds it;
      a single source is a filter, not a prerequisite for seeing files. */
   const [source, setSource] = useState<SourceFilter>('all')
   const [total, setTotal] = useState<number | null>(null)
   const [assets, setAssets] = useState<MediaAsset[]>([])
   const [cursor, setCursor] = useState<string | null>(null)
   const [nextCursor, setNextCursor] = useState<string | null>(null)
   const [query, setQuery] = useState('')
   const [searchValue, setSearchValue] = useState('')
   const [folder, setFolder] = useState('')
   const [usageFilter, setUsageFilter] = useState<'' | 'used' | 'unused'>('')
   const [typeFilter, setTypeFilter] = useState<
      '' | 'image' | 'video' | 'other'
   >('')
   const [showDeleted, setShowDeleted] = useState(false)
   const [large, setLarge] = useState(false)
   const [loading, setLoading] = useState(true)
   const [message, setMessage] = useState('')
   const [uploadStatus, setUploadStatus] = useState('')
   const [lastAutoSyncAt, setLastAutoSyncAt] = useState<string | null>(null)
   const [selected, setSelected] = useState<string[]>([])
   const [active, setActive] = useState<MediaAsset | null>(null)
   const [usage, setUsage] = useState<MediaUsage[]>([])
   const [saving, setSaving] = useState(false)
   const [purging, setPurging] = useState(false)
   const [confirmAction, setConfirmAction] = useState<
      'bulk-delete' | 'purge' | 'remove' | null
   >(null)
   const [replacing, setReplacing] = useState(false)
   const [hardDeleteOpen, setHardDeleteOpen] = useState(false)
   const [confirmInUse, setConfirmInUse] = useState(false)
   const [hardDeleting, setHardDeleting] = useState(false)
   const [draggingFiles, setDraggingFiles] = useState(false)
   const fileInput = useRef<HTMLInputElement>(null)
   const cloudUploadTrigger = useRef<HTMLButtonElement>(null)
   const replaceInput = useRef<HTMLInputElement>(null)
   const detailsTrigger = useRef<HTMLElement | null>(null)
   const latestLoad = useRef(0)
   const latestDetails = useRef(0)

   const params = useMemo(() => {
      const value = new URLSearchParams()
      value.set(SOURCE, source)
      value.set('type', typeFilter || 'all')
      if (query) value.set(STRING_IF_QUERY_VALUE_SET_Q, query)
      if (folder) value.set(FOLDER, folder)
      if (usageFilter) value.set('usage', usageFilter)
      if (showDeleted) value.set('deleted', 'include')
      if (large)
         value.set(MIN_BYTES, String(BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE))
      if (cursor) value.set(CURSOR, cursor)
      return value.toString()
   }, [
      source,
      typeFilter,
      query,
      folder,
      usageFilter,
      showDeleted,
      large,
      cursor,
   ])

   const load = useCallback(async () => {
      const request = ++latestLoad.current
      setLoading(true)
      setMessage('')
      try {
         const formatApiAdminMediaLine309 = () => {
            const formatted = `/api/admin/media?${params}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminMediaLine309(), {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(runtimeT('messageLine269'))
         const result = (await response.json()) as {
            assets: MediaAsset[]
            nextCursor: string | null
            sources?: Source[]
            total?: number
            autoSync?: {
               status: 'synced' | 'skipped' | 'failed' | 'unconfigured'
               lastSyncedAt: string | null
            } | null
         }
         if (request !== latestLoad.current) return
         setAssets((current) => {
            const page = result.assets.map((asset) => fromApiAsset(asset))
            if (!cursor) return page
            const byId = new Map(current.map((asset) => [asset.id, asset]))
            for (const asset of page) byId.set(asset.id, asset)
            return [...byId.values()]
         })
         setNextCursor(result.nextCursor)
         if (result.autoSync?.lastSyncedAt)
            setLastAutoSyncAt(result.autoSync.lastSyncedAt)
         if (result.autoSync?.status === 'failed')
            setMessage(runtimeT('autoSyncFailed'))
         if (result.sources) setSources(result.sources)
         if (!cursor && typeof result.total === 'number') setTotal(result.total)
      } catch (error) {
         if (request !== latestLoad.current) return
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine287')
         )
      } finally {
         if (request === latestLoad.current) setLoading(false)
      }
   }, [params, cursor])

   useEffect(() => {
      const timeout = globalThis.setTimeout(() => {
         void load()
      }, 0)
      return () => {
         globalThis.clearTimeout(timeout)
         latestLoad.current += 1
      }
   }, [load])

   const closeDetails = () => {
      latestDetails.current += 1
      setActive(null)
   }

   const openDetails = async (asset: MediaAsset) => {
      const request = ++latestDetails.current
      detailsTrigger.current =
         document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null
      setActive(asset)
      setUsage(asset.usage)
      setConfirmInUse(false)
      try {
         const formatApiAdminMediaLine363 = () => {
            const formatted =
               `/api/admin/media/${encodeURIComponent(asset.id)}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminMediaLine363(), {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(runtimeT('messageLine322'))
         const result = (await response.json()) as {
            asset: MediaAsset
            usage: MediaUsage[]
         }
         if (request !== latestDetails.current) return
         setActive(fromApiAsset(result.asset))
         setUsage(result.usage)
      } catch (error) {
         if (request !== latestDetails.current) return
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine333')
         )
      }
   }

   /* Uploads still need one destination: the filtered source, or Blob
      when the explorer is showing every source. */
   const uploadSource = resolveUploadSource(source, sources)

   const uploadFiles = async (files: FileList | null) => {
      if (!files?.length) return
      if (uploadSource !== BLOB) {
         setMessage(runtimeT('setMessageLine342'))
         return
      }
      const list = [...files]
      let completed = 0
      for (const file of list) {
         setUploadStatus(
            runtimeT('setUploadStatusLine350', {
               value0: completed + 1,
               value1: list.length,
               value2: file.name,
            })
         )
         const result = await uploadImageToBlob(
            file,
            undefined,
            (percentage) => {
               setUploadStatus(
                  runtimeT('setUploadStatusLine357', {
                     value0: completed + 1,
                     value1: list.length,
                     value2: file.name,
                     value3: Math.round(percentage),
                  })
               )
            }
         )
         if (result.ok) {
            completed += 1
         } else {
            setMessage(
               runtimeT('setMessageLine364', {
                  value0: file.name,
                  value1: uploadErrorMessage(result.message),
               })
            )
         }
      }
      setUploadStatus(
         completed === list.length
            ? runtimeT('formatLine369', { value0: completed })
            : runtimeT('formatLine370', {
                 value0: completed,
                 value1: list.length,
              })
      )
      if (fileInput.current) fileInput.current.value = ''
      setCursor(null)
      await load()
   }

   const saveDetails = async () => {
      if (!active) return
      setSaving(true)
      try {
         const formatApiAdminMediaLine426 = () => {
            const formatted =
               `/api/admin/media/${encodeURIComponent(active.id)}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminMediaLine426(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               name: active.name,
               alt: active.alt,
               folder: active.folder,
            }),
         })
         if (!response.ok) throw new Error(runtimeT('messageLine393'))
         const saved = fromApiAsset((await response.json()) as ApiMediaAsset)
         setActive(saved)
         setAssets((items) =>
            items.map((item) =>
               item.id === saved.id ? { ...item, ...saved } : item
            )
         )
         setMessage(runtimeT('setMessageLine401'))
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine404')
         )
      } finally {
         setSaving(false)
      }
   }

   const replaceActiveFile = async (file: File | undefined) => {
      if (!file || !active) return

      setReplacing(true)
      setMessage('')
      setUploadStatus(runtimeT('setUploadStatusLine416', { value0: file.name }))
      try {
         let updated: MediaAsset
         const onProgress = (percentage: number) => {
            setUploadStatus(
               runtimeT('setUploadStatusLine421', {
                  value0: file.name,
                  value1: Math.round(percentage),
               })
            )
         }
         if (active.provider === BLOB) {
            const result = await uploadImageToBlob(
               file,
               {
                  id: active.id,
                  pathname: active.pathname,
                  mime: active.mime,
               },
               onProgress
            )
            if (!result.ok) {
               setMessage(uploadErrorMessage(result.message))
               return
            }
            updated = { ...active, size: file.size, mime: file.type }
         } else {
            const result = await replaceCloudinaryImage(
               active.id,
               file,
               onProgress
            )
            if (!result.ok) {
               setMessage(
                  result.message === FILE_TOO_LARGE_2 ||
                     result.message === UNSUPPORTED_IMAGE_FORMAT_2
                     ? uploadErrorMessage(result.message)
                     : runtimeT('messageLine450')
               )
               return
            }
            updated = fromApiAsset(result.asset)
         }
         setActive(updated)
         setAssets((items) =>
            items.map((item) => (item.id === active.id ? updated : item))
         )
         setMessage(runtimeT('setMessageLine461'))
         setUploadStatus(runtimeT('setUploadStatusLine463'))
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine466')
         )
      } finally {
         setReplacing(false)
         if (replaceInput.current) replaceInput.current.value = ''
      }
   }

   const bulkAction = async (action: 'move' | 'delete') => {
      if (selected.length === 0) return
      const body =
         action === MOVE
            ? { action, ids: selected, folder: folder || OTHER }
            : { action, ids: selected }
      try {
         const response = await fetch(API_ADMIN_MEDIA_BULK, {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(body),
         })
         const result = (await response.json()) as { message?: string }
         if (!response.ok)
            throw new Error(
               result.message === MEDIA_IN_USE_2
                  ? runtimeT('messageLine490')
                  : runtimeT('messageLine491')
            )
         setSelected([])
         await load()
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine497')
         )
      }
   }

   const purgeExpired = async () => {
      setPurging(true)
      setMessage('')
      let cursor: string | null = null
      let purged = 0
      let failed = 0
      try {
         do {
            const response = await fetch(API_ADMIN_MEDIA_PURGE, {
               method: HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(cursor ? { cursor } : {}),
            })
            const result = (await response.json()) as {
               purged?: number
               failed?: number
               nextCursor?: string | null
            }
            if (!response.ok) throw new Error(runtimeT('messageLine521'))
            purged += result.purged ?? 0
            failed += result.failed ?? 0
            cursor = result.nextCursor ?? null
         } while (cursor)
         const failedNotice = failed
            ? runtimeT('formatLine526', { value0: failed })
            : ''
         setMessage(
            runtimeT('setMessageLine527', {
               value0: purged,
               value1: failedNotice,
            })
         )
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine530')
         )
      } finally {
         setPurging(false)
      }
   }

   /* Sync every configured store, not just the filtered one, so files that
      exist only in the other provider still reach the explorer. */
   const syncCurrentProvider = async () => {
      const targets = source === 'all' ? sources : [source]
      if (targets.length === 0) {
         setMessage(runtimeT('setMessageLine551'))
         return
      }
      let imported = 0
      for (const target of targets) {
         const result = await syncProviderPages(target)
         if (result === null) setMessage(runtimeT('setMessageLine551'))
         else imported += result
      }
      setUploadStatus(runtimeT('setUploadStatusLine562', { value0: imported }))
      setCursor(null)
      await load()
   }

   const removeActive = async () => {
      if (!active) return
      try {
         const formatApiAdminMediaLine615 =
            `/api/admin/media/${encodeURIComponent(active.id)}` as const
         const response = await fetch(formatApiAdminMediaLine615, {
            method: HTTP_DELETE_METHOD,
         })
         const result = (await response.json()) as {
            message?: string
            usage?: MediaUsage[]
         }
         if (response.status === HTTP_CONFLICT_STATUS) {
            setUsage(result.usage ?? [])
            setMessage(runtimeT('setMessageLine580'))
            return
         }
         if (!response.ok) throw new Error(runtimeT('messageLine583'))
         closeDetails()
         await load()
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : runtimeT('messageLine588')
         )
      }
   }

   const hardDeleteActive = async () => {
      if (!active) return
      setHardDeleting(true)
      try {
         const confirm =
            usage.length > 0 && confirmInUse ? '&confirmInUse=1' : ''
         const response = await fetch(
            `/api/admin/media/${encodeURIComponent(active.id)}?mode=hard${confirm}`,
            { method: HTTP_DELETE_METHOD }
         )
         const result = (await response.json()) as {
            message?: string
            usage?: MediaUsage[]
            providerStatus?: 'deleted' | 'already-gone' | 'not-configured'
         }
         if (response.status === HTTP_CONFLICT_STATUS) {
            /* Usage appeared since the sheet opened: show it and require
               the explicit checkbox before any retry. */
            setUsage(result.usage ?? [])
            setConfirmInUse(false)
            setMessage(runtimeT('setMessageLine580'))
            return
         }
         if (!response.ok) throw new Error(runtimeT('hardDeleteFailed'))
         setHardDeleteOpen(false)
         setConfirmInUse(false)
         setAssets((items) => items.filter((item) => item.id !== active.id))
         setSelected((items) => items.filter((id) => id !== active.id))
         setTotal((current) =>
            current === null ? current : Math.max(0, current - 1)
         )
         closeDetails()
         let doneMessage = runtimeT('hardDeleteDone')
         if (result.providerStatus === 'already-gone')
            doneMessage = runtimeT('hardDeleteAlreadyGone')
         if (result.providerStatus === 'not-configured')
            doneMessage = runtimeT('hardDeleteNotConfigured')
         setMessage(doneMessage)
      } catch (error) {
         setMessage(
            error instanceof Error
               ? error.message
               : runtimeT('hardDeleteFailed')
         )
      } finally {
         setHardDeleting(false)
      }
   }

   const resetFilterPage = () => {
      setCursor(null)
      setSelected([])
      /* The old filter's total must not sit under the new filter while the
         first page loads (or forever, when the usage scan cannot know an
         exact total and reports null). */
      setTotal(null)
      setNextCursor(null)
   }

   /* Every active filter reaches the export, and the label counts the
      filtered total, not just the rows loaded so far. */
   const exportParams = {
      source: source === 'all' ? undefined : source,
      q: query || undefined,
      folder: folder || undefined,
      type: typeFilter || undefined,
      usage: usageFilter || undefined,
      deleted: showDeleted ? 'include' : undefined,
      minBytes: large
         ? String(BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE)
         : undefined,
   }
   const exportCount = total ?? assets.length

   const confirmation = confirmationFor(confirmAction, selected.length)

   return (
      <main className="space-y-5 py-5 sm:py-6">
         <AdminPageHeader
            title={runtimeT('titleLine636')}
            description={runtimeT('descriptionLine637')}
            actions={
               <div className="flex flex-wrap gap-2">
                  <ExportMenu
                     count={exportCount}
                     params={exportParams}
                     endpoint="/api/admin/media/export"
                     filename="media-library.csv"
                     formats={[XLSX, CSV_SEMICOLON, STRING_FORMATS_XLSX_CSV_S]}
                     label={t('exportCount', { count: String(exportCount) })}
                  />
                  {canDelete && (
                     <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                           setConfirmAction(PURGE)
                        }}
                        disabled={purging}
                     >
                        {purging ? (
                           <LoaderCircle className="me-2 h-4 w-4 animate-spin" />
                        ) : (
                           <Trash2 className="me-2 h-4 w-4" />
                        )}
                        {runtimeT('textLine661')}
                     </Button>
                  )}
                  <Button
                     type="button"
                     variant="outline"
                     onClick={() => void syncCurrentProvider()}
                     disabled={!canWrite}
                  >
                     <RefreshCw className="me-2 h-4 w-4" />
                     {runtimeT('textLine671')}
                  </Button>
                  {uploadSource === CLOUDINARY_2 ? (
                     <ImageUpload
                        source="cloudinary"
                        triggerRef={cloudUploadTrigger}
                        multiple
                        disabled={!canWrite}
                        value={[]}
                        showGallery={false}
                        onChange={() => {
                           setSelected([])
                           if (cursor) setCursor(null)
                           else void load()
                        }}
                     />
                  ) : (
                     <>
                        <Button
                           type="button"
                           aria-label={runtimeT('aria_labelLine692')}
                           className={
                              draggingFiles
                                 ? 'outline outline-2 outline-primary'
                                 : ''
                           }
                           onClick={() => {
                              fileInput.current?.click()
                           }}
                           onDragEnter={(event) => {
                              event.preventDefault()
                              setDraggingFiles(true)
                           }}
                           onDragOver={(event) => {
                              event.preventDefault()
                           }}
                           onDragLeave={(event) => {
                              if (
                                 !event.currentTarget.contains(
                                    event.relatedTarget as Node
                                 )
                              ) {
                                 setDraggingFiles(false)
                              }
                           }}
                           onDrop={(event) => {
                              event.preventDefault()
                              setDraggingFiles(false)
                              if (canWrite) {
                                 void uploadFiles(event.dataTransfer.files)
                              }
                           }}
                           disabled={!canWrite || uploadSource !== BLOB}
                        >
                           <ImagePlus className="me-2 h-4 w-4" />
                           {draggingFiles
                              ? runtimeT('messageLine728')
                              : runtimeT('messageLine729')}
                        </Button>
                        <ControlInput
                           ref={fileInput}
                           className="hidden"
                           type="file"
                           accept="image/jpeg,image/png,image/webp,image/avif"
                           multiple
                           onChange={(event) => {
                              void uploadFiles(event.target.files)
                           }}
                        />
                     </>
                  )}
               </div>
            }
         />
         <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
               <form
                  className="flex min-w-0 gap-2"
                  onSubmit={(event) => {
                     event.preventDefault()
                     setQuery(searchValue)
                     resetFilterPage()
                  }}
               >
                  <Input
                     className="min-w-0 flex-1"
                     aria-label={runtimeT('aria_labelLine757')}
                     placeholder={runtimeT('placeholderLine758')}
                     value={searchValue}
                     onChange={(event) => {
                        setSearchValue(event.target.value)
                     }}
                  />
                  <Button
                     aria-label={runtimeT('aria_labelLine764')}
                     type="submit"
                     variant="outline"
                  >
                     <Search className="h-4 w-4" />
                  </Button>
               </form>
               <Select
                  dir="rtl"
                  value={source}
                  onValueChange={(value) => {
                     setSource(value as SourceFilter)
                     resetFilterPage()
                  }}
               >
                  <SelectTrigger
                     aria-label={runtimeT('aria_labelLine769')}
                     className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                  >
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value="all">
                        {runtimeT('allSources')}
                     </SelectItem>
                     <SelectItem value={BLOB}>{VERCEL_BLOB}</SelectItem>
                     <SelectItem value={CLOUDINARY_2}>{CLOUDINARY}</SelectItem>
                  </SelectContent>
               </Select>
               <Select
                  dir="rtl"
                  value={folder || ALL}
                  onValueChange={(value) => {
                     setFolder(value === ALL ? '' : value)
                     resetFilterPage()
                  }}
               >
                  <SelectTrigger
                     aria-label={runtimeT('aria_labelLine784')}
                     className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                  >
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value={ALL}>
                        {runtimeT('textLine792')}
                     </SelectItem>
                     {FOLDERS.map((item) => (
                        <SelectItem key={item} value={item}>
                           {FOLDER_LABELS[item]}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
               <Select
                  dir="rtl"
                  value={typeFilter || ALL}
                  onValueChange={(value) => {
                     setTypeFilter(
                        value === ALL
                           ? ''
                           : (value as 'image' | 'video' | 'other')
                     )
                     resetFilterPage()
                  }}
               >
                  <SelectTrigger
                     aria-label={runtimeT('typeLabel')}
                     className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                  >
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value={ALL}>{runtimeT('allTypes')}</SelectItem>
                     <SelectItem value="image">
                        {runtimeT('typeImage')}
                     </SelectItem>
                     <SelectItem value="video">
                        {runtimeT('typeVideo')}
                     </SelectItem>
                     <SelectItem value="other">
                        {runtimeT('typeOther')}
                     </SelectItem>
                  </SelectContent>
               </Select>
               <Select
                  dir="rtl"
                  value={usageFilter || ALL}
                  onValueChange={(value) => {
                     setUsageFilter(
                        value === ALL ? '' : (value as 'used' | 'unused')
                     )
                     resetFilterPage()
                  }}
               >
                  <SelectTrigger
                     aria-label={runtimeT('usageLabel')}
                     className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                  >
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value={ALL}>{runtimeT('usageAll')}</SelectItem>
                     <SelectItem value="used">
                        {runtimeT('usageUsed')}
                     </SelectItem>
                     <SelectItem value="unused">
                        {runtimeT('usageUnused')}
                     </SelectItem>
                  </SelectContent>
               </Select>
               <label className="flex items-center gap-2 text-sm">
                  <ControlInput
                     type="checkbox"
                     checked={showDeleted}
                     onChange={(event) => {
                        setShowDeleted(event.target.checked)
                        resetFilterPage()
                     }}
                  />
                  {runtimeT('showDeleted')}
               </label>
               <label className="flex items-center gap-2 text-sm">
                  <ControlInput
                     type="checkbox"
                     checked={large}
                     onChange={(event) => {
                        setLarge(event.target.checked)
                        resetFilterPage()
                     }}
                  />
                  {runtimeT('textLine818')}
               </label>
            </div>
            {canWrite && selected.length > 0 && (
               <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3">
                  <span className="me-auto text-sm">
                     {selected.length}
                     {runtimeT('textLine825')}
                  </span>
                  <Button
                     variant="outline"
                     onClick={() => void bulkAction(MOVE)}
                  >
                     {runtimeT('textLine830')}
                  </Button>
                  {canDelete && (
                     <Button
                        variant="destructive"
                        onClick={() => {
                           setConfirmAction(BULK_DELETE)
                        }}
                     >
                        {runtimeT('textLine839')}
                     </Button>
                  )}
                  <Button
                     variant="ghost"
                     onClick={() => {
                        setSelected([])
                     }}
                  >
                     {runtimeT('textLine848')}
                  </Button>
               </div>
            )}
            {uploadStatus && (
               <p aria-live="polite" className="text-sm text-muted-foreground">
                  {uploadStatus}
               </p>
            )}
            {message && (
               <p role="status" className="text-sm text-warning-foreground">
                  {message}
               </p>
            )}
            {loading && (
               <div className="flex items-center justify-center gap-2 py-16">
                  <LoaderCircle className="h-5 w-5 animate-spin" />
                  {runtimeT('textLine865')}
               </div>
            )}
            {!loading && assets.length === 0 && (
               <MediaLibraryEmptyState
                  filtered={Boolean(
                     query ||
                     folder ||
                     usageFilter ||
                     typeFilter ||
                     showDeleted ||
                     large
                  )}
                  canUpload={canWrite && sources.length > 0}
                  onClear={() => {
                     setQuery('')
                     setSearchValue('')
                     setFolder('')
                     setUsageFilter('')
                     setTypeFilter('')
                     setShowDeleted(false)
                     setSource('all')
                     setLarge(false)
                     resetFilterPage()
                  }}
                  onUpload={() => {
                     if (uploadSource === CLOUDINARY_2)
                        cloudUploadTrigger.current?.click()
                     else fileInput.current?.click()
                  }}
               />
            )}
            {total !== null && !loading && (
               <p className="text-sm text-muted-foreground">
                  {runtimeT('totalCount', {
                     value0: total.toLocaleString(PERSIAN_REGION_LOCALE),
                  })}
                  {lastAutoSyncAt && (
                     <>
                        {' · '}
                        {runtimeT('autoSyncLast', {
                           value0: new Intl.DateTimeFormat(
                              PERSIAN_REGION_LOCALE,
                              { hour: '2-digit', minute: '2-digit' }
                           ).format(new Date(lastAutoSyncAt)),
                        })}
                     </>
                  )}
               </p>
            )}
            {!loading && assets.length > 0 && (
               <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                  {assets.map((asset) => (
                     <article
                        key={asset.id}
                        className="group min-w-0 overflow-hidden rounded-lg border bg-background"
                     >
                        <div className="relative aspect-square bg-muted">
                           <MediaPreview
                              asset={asset}
                              sizes="(min-width: 1280px) 16vw, 50vw"
                              className="absolute h-full w-full object-cover"
                           />
                           {canWrite && (
                              <ControlInput
                                 aria-label={runtimeT('formatLine903', {
                                    value0: asset.name,
                                 })}
                                 type="checkbox"
                                 className="absolute start-2 top-2 z-10 h-5 w-5"
                                 checked={selected.includes(asset.id)}
                                 onChange={(event) => {
                                    setSelected((current) =>
                                       event.target.checked
                                          ? [...current, asset.id]
                                          : current.filter(
                                               (id) => id !== asset.id
                                            )
                                    )
                                 }}
                              />
                           )}
                           <ButtonBase
                              type="button"
                              className="absolute inset-0"
                              aria-label={runtimeT('formatLine921', {
                                 value0: asset.name,
                              })}
                              onClick={() => void openDetails(asset)}
                           />
                        </div>
                        <div className="space-y-2 p-3">
                           <ButtonBase
                              type="button"
                              className="block w-full text-start"
                              onClick={() => void openDetails(asset)}
                           >
                              <span className="block truncate text-sm font-medium">
                                 {asset.name}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                 {formatBytes(asset.size)}
                                 {runtimeT('textLine934')}
                                 {asset.provider === BLOB
                                    ? VERCEL_BLOB
                                    : CLOUDINARY}
                                 {runtimeT('textLine934')}
                                 {new Date(asset.uploadedAt).toLocaleDateString(
                                    PERSIAN_REGION_LOCALE
                                 )}
                              </span>
                           </ButtonBase>
                           <MediaUsageChips asset={asset} />
                        </div>
                     </article>
                  ))}
               </div>
            )}
            {nextCursor && (
               <div className="flex justify-center">
                  <Button
                     variant="outline"
                     disabled={loading}
                     onClick={() => {
                        setCursor(nextCursor)
                     }}
                  >
                     {runtimeT('textLine950')}
                  </Button>
               </div>
            )}
         </section>
         <DialogPrimitive.Root
            open={active !== null}
            onOpenChange={(open) => {
               if (!open) closeDetails()
            }}
         >
            {active && (
               <DialogPrimitive.Portal>
                  <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
                  <DialogPrimitive.Content
                     aria-describedby={undefined}
                     onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        detailsTrigger.current?.focus()
                     }}
                     className="fixed inset-y-0 end-0 z-50 h-full w-full max-w-xl overflow-y-auto bg-background p-5 shadow-xl"
                  >
                     <div className="mb-4 flex items-center justify-between">
                        <DialogPrimitive.Title className="text-lg font-semibold">
                           {runtimeT('textLine974')}
                        </DialogPrimitive.Title>
                        <Button
                           variant="ghost"
                           size="icon"
                           aria-label={runtimeT('aria_labelLine980')}
                           onClick={() => {
                              closeDetails()
                           }}
                        >
                           <X className="h-4 w-4" />
                        </Button>
                     </div>
                     <div className="relative mb-4 aspect-video overflow-hidden rounded-lg bg-muted">
                        <MediaPreview
                           asset={active}
                           sizes="100vw"
                           className="absolute h-full w-full object-contain"
                           controls
                        />
                     </div>
                     <div className="space-y-3">
                        <label htmlFor="media-name" className="block text-sm">
                           {runtimeT('textLine997')}
                           <Input
                              id="media-name"
                              disabled={!canWrite}
                              value={active.name}
                              onChange={(event) => {
                                 setActive({
                                    ...active,
                                    name: event.target.value,
                                 })
                              }}
                           />
                        </label>
                        <label htmlFor="media-alt" className="block text-sm">
                           {runtimeT('textLine1011')}
                           <Input
                              id="media-alt"
                              disabled={!canWrite}
                              value={active.alt ?? ''}
                              onChange={(event) => {
                                 setActive({
                                    ...active,
                                    alt: event.target.value || null,
                                 })
                              }}
                           />
                        </label>
                        <label className="block text-sm">
                           {runtimeT('textLine1025')}
                           <Select
                              dir="rtl"
                              disabled={!canWrite}
                              value={active.folder ?? NONE}
                              onValueChange={(value) => {
                                 setActive({
                                    ...active,
                                    folder: value === NONE ? null : value,
                                 })
                              }}
                           >
                              <SelectTrigger
                                 aria-label={runtimeT('textLine1025')}
                                 className="mt-1 h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
                              >
                                 <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                 <SelectItem value={NONE}>
                                    {runtimeT('textLine1038')}
                                 </SelectItem>
                                 {FOLDERS.map((item) => (
                                    <SelectItem key={item} value={item}>
                                       {FOLDER_LABELS[item]}
                                    </SelectItem>
                                 ))}
                              </SelectContent>
                           </Select>
                        </label>
                        {canWrite && active.mime.startsWith(IMAGE) && (
                           <div className="space-y-2">
                              <ControlInput
                                 ref={replaceInput}
                                 className="hidden"
                                 type="file"
                                 accept="image/jpeg,image/png,image/webp,image/avif"
                                 onChange={(event) => {
                                    void replaceActiveFile(
                                       event.target.files?.[0]
                                    )
                                 }}
                              />
                              <Button
                                 type="button"
                                 variant="outline"
                                 disabled={replacing}
                                 onClick={() => replaceInput.current?.click()}
                              >
                                 {replacing
                                    ? runtimeT('messageLine1066')
                                    : runtimeT('messageLine1067')}
                              </Button>
                              <p className="text-xs text-muted-foreground">
                                 {active.provider === BLOB
                                    ? runtimeT('messageLine1071')
                                    : runtimeT('messageLine1072')}
                              </p>
                           </div>
                        )}
                        {canWrite && (
                           <Button
                              disabled={saving}
                              onClick={() => void saveDetails()}
                           >
                              {saving
                                 ? runtimeT('messageLine1081')
                                 : runtimeT('messageLine1081_2')}
                           </Button>
                        )}
                        <div className="rounded-lg border p-3 text-sm">
                           <p>
                              {active.width ?? EMPTY_VALUE_MARKER}
                              {runtimeT('textLine1086')}
                              {active.height ?? EMPTY_VALUE_MARKER}
                              {runtimeT('textLine1086_2')}{' '}
                              {formatBytes(active.size)}
                              {runtimeT('textLine934')}
                              {active.mime}
                           </p>
                           <p className="mt-1 break-all text-muted-foreground">
                              {active.url}
                           </p>
                           <p className="mt-1">
                              {runtimeT('textLine1092')}{' '}
                              {active.provider === BLOB ? BLOB_2 : CLOUDINARY}{' '}
                              {runtimeT('textLine1086_2')}{' '}
                              {new Date(active.uploadedAt).toLocaleDateString(
                                 PERSIAN_REGION_LOCALE
                              )}
                           </p>
                        </div>
                        <section>
                           <h3 className="mb-2 font-medium">
                              {runtimeT('textLine1104')}
                              {usage.length}
                              {runtimeT('textLine1105')}
                           </h3>
                           {usage.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                 {runtimeT('textLine1108')}
                              </p>
                           ) : (
                              <ul className="space-y-2">
                                 {usage.map((item) => {
                                    const formatItemKindItemIdLine1123 = () => {
                                       const formatted =
                                          `${item.kind}:${item.id}` as const
                                       return formatted
                                    }
                                    return (
                                       <li key={formatItemKindItemIdLine1123()}>
                                          <a
                                             className="text-sm text-primary underline"
                                             href={item.href}
                                          >
                                             {usageKindLabel(item.kind)}:{' '}
                                             {item.label}
                                          </a>
                                       </li>
                                    )
                                 })}
                              </ul>
                           )}
                        </section>
                        {canDelete && (
                           <div className="flex flex-wrap gap-2">
                              {!active.deletedAt && (
                                 <Button
                                    variant="outline"
                                    onClick={() => {
                                       setConfirmAction(REMOVE)
                                    }}
                                 >
                                    {runtimeT('textLine1132')}
                                 </Button>
                              )}
                              <Button
                                 variant="destructive"
                                 onClick={() => {
                                    setConfirmInUse(false)
                                    setHardDeleteOpen(true)
                                 }}
                              >
                                 <Trash2 className="me-2 h-4 w-4" />
                                 {runtimeT('hardDelete')}
                              </Button>
                           </div>
                        )}
                     </div>
                  </DialogPrimitive.Content>
               </DialogPrimitive.Portal>
            )}
         </DialogPrimitive.Root>
         {active && (
            <HardDeleteDialog
               asset={active}
               usage={usage}
               open={hardDeleteOpen}
               confirmInUse={confirmInUse}
               deleting={hardDeleting}
               cancelLabel={t('cancel')}
               onConfirmInUseChange={setConfirmInUse}
               onClose={() => {
                  setHardDeleteOpen(false)
               }}
               onConfirm={() => void hardDeleteActive()}
            />
         )}
         <ConfirmDialog
            open={confirmAction !== null}
            onOpenChange={(open) => {
               if (!open) setConfirmAction(null)
            }}
            title={confirmation.title}
            description={confirmation.description}
            confirmLabel={confirmation.label}
            loading={purging}
            onConfirm={() => {
               const action = confirmAction
               setConfirmAction(null)
               switch (action) {
                  case PURGE: {
                     void purgeExpired()
                     break
                  }
                  case BULK_DELETE: {
                     void bulkAction(DELETE_2)
                     break
                  }
                  case REMOVE: {
                     void removeActive()
                     break
                  }
               }
            }}
         />
      </main>
   )
}

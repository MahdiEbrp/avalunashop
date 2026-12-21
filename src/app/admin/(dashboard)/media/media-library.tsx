'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import ImageUpload from '@/components/admin/shared/image-upload'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { SelectField } from '@/components/ui/select-field'
import { replaceCloudinaryImage } from '@/lib/cloudinary-replace'
import { isSafeMediaUrl } from '@/lib/media-url'
import { uploadErrorMessage, uploadImageToBlob } from '@/lib/upload-blob'
import { isSafeVideoUrl } from '@/lib/video-media'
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
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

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
}

interface MediaUsage {
   kind: string
   id: string
   label: string
   href: string
}
type Source = 'blob' | 'cloudinary'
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
      usageCount: asset.usageCount ?? 0,
   }
}
const FOLDER_LABELS: Record<string, string> = {
   product: 'محصول',
   brand: 'برند',
   category: 'دسته‌بندی',
   banner: 'بنر',
   blog: 'بلاگ',
   content: 'محتوا',
   other: 'سایر',
}

function formatBytes(bytes: number) {
   if (bytes < 1024) return `${bytes} بایت`
   if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} کیلوبایت`
   return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`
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
   if (asset.mime.startsWith('video/')) {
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
               label="زیرنویس در دسترس نیست"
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
            title="رسانه‌ای با این فیلترها پیدا نشد."
            action={
               <Button type="button" variant="outline" onClick={onClear}>
                  پاک‌کردن فیلترها
               </Button>
            }
         />
      )
   }
   return (
      <AdminEmptyState
         icon={ImageOff}
         title="هنوز رسانه‌ای ثبت نشده است."
         action={
            canUpload ? (
               <Button type="button" onClick={onUpload}>
                  بارگذاری فایل
               </Button>
            ) : null
         }
      />
   )
}

export function MediaLibrary({
   canWrite,
   canDelete,
}: Readonly<{ canWrite: boolean; canDelete: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   const [sources, setSources] = useState<Source[]>([])
   const [source, setSource] = useState<Source | ''>('')
   const [assets, setAssets] = useState<MediaAsset[]>([])
   const [cursor, setCursor] = useState<string | null>(null)
   const [nextCursor, setNextCursor] = useState<string | null>(null)
   const [query, setQuery] = useState('')
   const [searchValue, setSearchValue] = useState('')
   const [folder, setFolder] = useState('')
   const [unused, setUnused] = useState(false)
   const [large, setLarge] = useState(false)
   const [loading, setLoading] = useState(true)
   const [message, setMessage] = useState('')
   const [uploadStatus, setUploadStatus] = useState('')
   const [selected, setSelected] = useState<string[]>([])
   const [active, setActive] = useState<MediaAsset | null>(null)
   const [usage, setUsage] = useState<MediaUsage[]>([])
   const [saving, setSaving] = useState(false)
   const [purging, setPurging] = useState(false)
   const [confirmAction, setConfirmAction] = useState<
      'bulk-delete' | 'purge' | 'remove' | null
   >(null)
   const [replacing, setReplacing] = useState(false)
   const [draggingFiles, setDraggingFiles] = useState(false)
   const fileInput = useRef<HTMLInputElement>(null)
   const cloudUploadTrigger = useRef<HTMLButtonElement>(null)
   const replaceInput = useRef<HTMLInputElement>(null)
   const detailsTrigger = useRef<HTMLElement | null>(null)
   const latestLoad = useRef(0)
   const latestDetails = useRef(0)

   const params = useMemo(() => {
      const value = new URLSearchParams()
      if (source) value.set('source', source)
      value.set('includeVideos', '1')
      if (query) value.set('q', query)
      if (folder) value.set('folder', folder)
      if (unused) value.set('unused', '1')
      if (large) value.set('minBytes', String(1024 * 1024))
      if (cursor) value.set('cursor', cursor)
      return value.toString()
   }, [source, query, folder, unused, large, cursor])

   const load = useCallback(async () => {
      const request = ++latestLoad.current
      setLoading(true)
      setMessage('')
      try {
         if (!source) {
            const response = await fetch('/api/admin/media', {
               cache: FETCH_CACHE_NO_STORE,
            })
            if (!response.ok) throw new Error('دریافت منابع رسانه ناموفق بود.')
            const result = (await response.json()) as { sources: Source[] }
            if (request !== latestLoad.current) return
            setSources(result.sources)
            setSource(result.sources[0] ?? '')
            if (result.sources.length === 0) setAssets([])
            return
         }
         const response = await fetch(`/api/admin/media?${params}`, {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok)
            throw new Error('بارگذاری کتابخانه رسانه ناموفق بود.')
         const result = (await response.json()) as {
            assets: MediaAsset[]
            nextCursor: string | null
         }
         if (request !== latestLoad.current) return
         setAssets((current) => {
            const page = result.assets
            if (!cursor) return page
            const byId = new Map(current.map((asset) => [asset.id, asset]))
            for (const asset of page) byId.set(asset.id, asset)
            return [...byId.values()]
         })
         setNextCursor(result.nextCursor)
         setSources((current) => (current.length > 0 ? current : [source]))
      } catch (error) {
         if (request !== latestLoad.current) return
         setMessage(
            error instanceof Error ? error.message : 'خطا در دریافت رسانه‌ها.'
         )
      } finally {
         if (request === latestLoad.current) setLoading(false)
      }
   }, [source, params, cursor])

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
      setUsage([])
      try {
         const response = await fetch(
            `/api/admin/media/${encodeURIComponent(asset.id)}`,
            { cache: FETCH_CACHE_NO_STORE }
         )
         if (!response.ok) throw new Error('جزئیات رسانه دریافت نشد.')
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
            error instanceof Error ? error.message : 'خطا در دریافت جزئیات.'
         )
      }
   }

   const uploadFiles = async (files: FileList | null) => {
      if (!files?.length) return
      if (source !== 'blob') {
         setMessage(
            'برای آپلود چندفایلی، فضای Blob را در تنظیمات رسانه انتخاب کنید.'
         )
         return
      }
      const list = [...files]
      let completed = 0
      for (const file of list) {
         setUploadStatus(
            `در حال بارگذاری ${completed + 1} از ${list.length}: ${file.name}`
         )
         const result = await uploadImageToBlob(
            file,
            undefined,
            (percentage) => {
               setUploadStatus(
                  `در حال بارگذاری ${completed + 1} از ${list.length}: ${file.name} (${Math.round(percentage)}٪)`
               )
            }
         )
         if (result.ok) {
            completed += 1
         } else {
            setMessage(`${file.name}: ${uploadErrorMessage(result.message)}`)
         }
      }
      setUploadStatus(
         completed === list.length
            ? `${completed} فایل بارگذاری شد.`
            : `${completed} از ${list.length} فایل بارگذاری شد.`
      )
      if (fileInput.current) fileInput.current.value = ''
      setCursor(null)
      await load()
   }

   const saveDetails = async () => {
      if (!active) return
      setSaving(true)
      try {
         const response = await fetch(
            `/api/admin/media/${encodeURIComponent(active.id)}`,
            {
               method: 'PATCH',
               headers: { 'content-type': 'application/json' },
               body: JSON.stringify({
                  name: active.name,
                  alt: active.alt,
                  folder: active.folder,
               }),
            }
         )
         if (!response.ok) throw new Error('ذخیره مشخصات رسانه ناموفق بود.')
         const saved = fromApiAsset((await response.json()) as ApiMediaAsset)
         setActive(saved)
         setAssets((items) =>
            items.map((item) =>
               item.id === saved.id ? { ...item, ...saved } : item
            )
         )
         setMessage('مشخصات ذخیره شد.')
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : 'خطا در ذخیره مشخصات.'
         )
      } finally {
         setSaving(false)
      }
   }

   const replaceActiveFile = async (file: File | undefined) => {
      if (!file || !active) return

      setReplacing(true)
      setMessage('')
      setUploadStatus(`در حال جایگزینی ${file.name}…`)
      try {
         let updated: MediaAsset
         const onProgress = (percentage: number) => {
            setUploadStatus(
               `در حال جایگزینی ${file.name} (${Math.round(percentage)}٪)`
            )
         }
         if (active.provider === 'blob') {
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
                  result.message === 'FILE_TOO_LARGE' ||
                     result.message === 'UNSUPPORTED_IMAGE_FORMAT'
                     ? uploadErrorMessage(result.message)
                     : 'جایگزینی در Cloudinary ناموفق بود؛ دوباره تلاش کنید.'
               )
               return
            }
            updated = fromApiAsset(result.asset)
         }
         setActive(updated)
         setAssets((items) =>
            items.map((item) => (item.id === active.id ? updated : item))
         )
         setMessage(
            'فایل جایگزین شد؛ شناسهٔ رسانه و ارجاع‌های ثبت‌شده حفظ شدند.'
         )
         setUploadStatus('جایگزینی انجام شد.')
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : 'جایگزینی فایل ناموفق بود.'
         )
      } finally {
         setReplacing(false)
         if (replaceInput.current) replaceInput.current.value = ''
      }
   }

   const bulkAction = async (action: 'move' | 'delete') => {
      if (selected.length === 0) return
      const body =
         action === 'move'
            ? { action, ids: selected, folder: folder || 'other' }
            : { action, ids: selected }
      try {
         const response = await fetch('/api/admin/media/bulk', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
         })
         const result = (await response.json()) as { message?: string }
         if (!response.ok)
            throw new Error(
               result.message === 'MEDIA_IN_USE'
                  ? 'برخی رسانه‌ها در حال استفاده‌اند و حذف نشدند.'
                  : 'عملیات گروهی انجام نشد.'
            )
         setSelected([])
         await load()
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : 'خطا در عملیات گروهی.'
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
            const response = await fetch('/api/admin/media/purge', {
               method: 'POST',
               headers: { 'content-type': 'application/json' },
               body: JSON.stringify(cursor ? { cursor } : {}),
            })
            const result = (await response.json()) as {
               purged?: number
               failed?: number
               nextCursor?: string | null
            }
            if (!response.ok)
               throw new Error('پاکسازی رسانه‌های منقضی ناموفق بود.')
            purged += result.purged ?? 0
            failed += result.failed ?? 0
            cursor = result.nextCursor ?? null
         } while (cursor)
         const failedNotice = failed ? `؛ ${failed} مورد ناموفق بود` : ''
         setMessage(`${purged} فایل برای همیشه پاک شد${failedNotice}.`)
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : 'پاکسازی رسانه ناموفق بود.'
         )
      } finally {
         setPurging(false)
      }
   }

   const syncCurrentProvider = async () => {
      if (!source) return
      let providerCursor: string | null = null
      let imported = 0
      for (let page = 0; page < 20; page += 1) {
         const response = await fetch('/api/admin/media/sync', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
               provider: source === 'blob' ? 'Blob' : 'Cloudinary',
               ...(providerCursor ? { cursor: providerCursor } : {}),
            }),
         })
         if (!response.ok) {
            setMessage('همگام‌سازی منبع رسانه ناموفق بود.')
            break
         }
         const result = (await response.json()) as {
            imported: number
            nextCursor: string | null
         }
         imported += result.imported
         providerCursor = result.nextCursor
         if (!providerCursor) break
      }
      setUploadStatus(`${imported} رسانه همگام‌سازی شد.`)
      setCursor(null)
      await load()
   }

   const removeActive = async () => {
      if (!active) return
      try {
         const response = await fetch(
            `/api/admin/media/${encodeURIComponent(active.id)}`,
            { method: 'DELETE' }
         )
         const result = (await response.json()) as {
            message?: string
            usage?: MediaUsage[]
         }
         if (response.status === 409) {
            setUsage(result.usage ?? [])
            setMessage('این رسانه در بخش‌های زیر استفاده شده و قابل حذف نیست.')
            return
         }
         if (!response.ok) throw new Error('حذف رسانه انجام نشد.')
         closeDetails()
         await load()
      } catch (error) {
         setMessage(
            error instanceof Error ? error.message : 'خطا در حذف رسانه.'
         )
      }
   }

   const resetFilterPage = () => {
      setCursor(null)
      setSelected([])
   }

   const exportParams = {
      source: source || undefined,
      q: query || undefined,
      folder: folder || undefined,
      unused: unused ? '1' : undefined,
      minBytes: large ? String(1024 * 1024) : undefined,
   }

   const confirmation = (() => {
      switch (confirmAction) {
         case 'purge': {
            return {
               title: 'پاکسازی حذف‌های ۳۰روزه',
               description:
                  'فقط فایل‌هایی که بیش از ۳۰ روز از حذف نرمشان گذشته، برای همیشه از فضای ذخیره‌سازی پاک شوند؟',
               label: 'پاکسازی حذف‌های ۳۰روزه',
            }
         }
         case 'bulk-delete': {
            return {
               title: 'حذف نرم رسانه',
               description: `حذف نرم ${selected.length} رسانه انجام شود؟`,
               label: 'حذف نرم',
            }
         }
         default: {
            return {
               title: 'حذف نرم رسانه',
               description: 'این رسانه به‌صورت نرم حذف شود؟',
               label: 'حذف نرم',
            }
         }
      }
   })()

   return (
      <main className="space-y-5 py-5 sm:py-6">
         <AdminPageHeader
            title="کتابخانهٔ رسانه"
            description="مدیریت فایل‌های تصویری، مشخصات و محل‌های استفاده"
            actions={
               <div className="flex flex-wrap gap-2">
                  <ExportMenu
                     count={assets.length}
                     params={exportParams}
                     endpoint="/api/admin/media/export"
                     filename="media-library.csv"
                     formats={['xlsx', 'csv-semicolon', 'csv']}
                     label={t('exportCount', { count: String(assets.length) })}
                  />
                  {canDelete && (
                     <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                           setConfirmAction('purge')
                        }}
                        disabled={purging}
                     >
                        {purging ? (
                           <LoaderCircle className="me-2 h-4 w-4 animate-spin" />
                        ) : (
                           <Trash2 className="me-2 h-4 w-4" />
                        )}
                        پاکسازی حذف‌های ۳۰روزه
                     </Button>
                  )}
                  <Button
                     type="button"
                     variant="outline"
                     onClick={() => void syncCurrentProvider()}
                     disabled={!canWrite}
                  >
                     <RefreshCw className="me-2 h-4 w-4" />
                     همگام‌سازی
                  </Button>
                  {source === 'cloudinary' ? (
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
                           aria-label="ناحیهٔ آپلود چندفایلی؛ برای انتخاب کلیک کنید یا فایل‌ها را رها کنید"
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
                           disabled={!canWrite || source !== 'blob'}
                        >
                           <ImagePlus className="me-2 h-4 w-4" />
                           {draggingFiles
                              ? 'فایل‌ها را رها کنید'
                              : 'آپلود چندفایلی'}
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
         <section className="space-y-4 rounded-xl border bg-card p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
               <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                     event.preventDefault()
                     setQuery(searchValue)
                     resetFilterPage()
                  }}
               >
                  <Input
                     aria-label="جست‌وجوی نام یا alt"
                     placeholder="نام یا متن جایگزین"
                     value={searchValue}
                     onChange={(event) => {
                        setSearchValue(event.target.value)
                     }}
                  />
                  <Button aria-label="جست‌وجو" type="submit" variant="outline">
                     <Search className="h-4 w-4" />
                  </Button>
               </form>
               <SelectField
                  aria-label="منبع"
                  className="h-10 rounded-md border bg-background px-3"
                  value={source}
                  onChange={(event) => {
                     setSource(event.target.value as Source)
                     resetFilterPage()
                  }}
               >
                  {sources.map((item) => (
                     <option key={item} value={item}>
                        {item === 'blob' ? 'Vercel Blob' : 'Cloudinary'}
                     </option>
                  ))}
               </SelectField>
               <SelectField
                  aria-label="پوشه"
                  className="h-10 rounded-md border bg-background px-3"
                  value={folder}
                  onChange={(event) => {
                     setFolder(event.target.value)
                     resetFilterPage()
                  }}
               >
                  <option value="">همهٔ پوشه‌ها</option>
                  {FOLDERS.map((item) => (
                     <option key={item} value={item}>
                        {FOLDER_LABELS[item]}
                     </option>
                  ))}
               </SelectField>
               <label className="flex items-center gap-2 text-sm">
                  <ControlInput
                     type="checkbox"
                     checked={unused}
                     onChange={(event) => {
                        setUnused(event.target.checked)
                        resetFilterPage()
                     }}
                  />
                  فقط استفاده‌نشده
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
                  بزرگ‌تر از ۱ مگابایت
               </label>
            </div>
            {canWrite && selected.length > 0 && (
               <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3">
                  <span className="me-auto text-sm">
                     {selected.length} مورد انتخاب شده
                  </span>
                  <Button
                     variant="outline"
                     onClick={() => void bulkAction('move')}
                  >
                     انتقال به پوشهٔ انتخاب‌شده
                  </Button>
                  {canDelete && (
                     <Button
                        variant="destructive"
                        onClick={() => {
                           setConfirmAction('bulk-delete')
                        }}
                     >
                        حذف نرم
                     </Button>
                  )}
                  <Button
                     variant="ghost"
                     onClick={() => {
                        setSelected([])
                     }}
                  >
                     لغو انتخاب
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
                  در حال بارگذاری…
               </div>
            )}
            {!loading && assets.length === 0 && (
               <MediaLibraryEmptyState
                  filtered={Boolean(query || folder || unused || large)}
                  canUpload={canWrite && Boolean(source)}
                  onClear={() => {
                     setQuery('')
                     setSearchValue('')
                     setFolder('')
                     setUnused(false)
                     setLarge(false)
                     resetFilterPage()
                  }}
                  onUpload={() => {
                     if (source === 'cloudinary')
                        cloudUploadTrigger.current?.click()
                     else fileInput.current?.click()
                  }}
               />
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
                                 aria-label={`انتخاب ${asset.name}`}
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
                              aria-label={`جزئیات ${asset.name}`}
                              onClick={() => void openDetails(asset)}
                           />
                        </div>
                        <ButtonBase
                           type="button"
                           className="block w-full p-3 text-start"
                           onClick={() => void openDetails(asset)}
                        >
                           <span className="block truncate text-sm font-medium">
                              {asset.name}
                           </span>
                           <span className="mt-1 block text-xs text-muted-foreground">
                              {formatBytes(asset.size)} · {asset.usageCount}{' '}
                              استفاده
                           </span>
                        </ButtonBase>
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
                     بارگذاری موارد بیشتر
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
                           جزئیات رسانه
                        </DialogPrimitive.Title>
                        <Button
                           variant="ghost"
                           size="icon"
                           aria-label="بستن"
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
                           نام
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
                           متن جایگزین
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
                           پوشه
                           <SelectField
                              className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                              disabled={!canWrite}
                              value={active.folder ?? ''}
                              onChange={(event) => {
                                 setActive({
                                    ...active,
                                    folder: event.target.value || null,
                                 })
                              }}
                           >
                              <option value="">بدون پوشه</option>
                              {FOLDERS.map((item) => (
                                 <option key={item} value={item}>
                                    {FOLDER_LABELS[item]}
                                 </option>
                              ))}
                           </SelectField>
                        </label>
                        {canWrite && active.mime.startsWith('image/') && (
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
                                    ? 'در حال جایگزینی…'
                                    : 'جایگزینی فایل'}
                              </Button>
                              <p className="text-xs text-muted-foreground">
                                 {active.provider === 'blob'
                                    ? 'قالب فایل باید با رسانهٔ فعلی یکسان باشد تا نشانی و ارجاع‌ها حفظ شوند.'
                                    : 'در Cloudinary نشانی نسخهٔ تازه در همهٔ ارجاع‌های شناخته‌شده به‌روزرسانی می‌شود.'}
                              </p>
                           </div>
                        )}
                        {canWrite && (
                           <Button
                              disabled={saving}
                              onClick={() => void saveDetails()}
                           >
                              {saving ? 'در حال ذخیره…' : 'ذخیره مشخصات'}
                           </Button>
                        )}
                        <div className="rounded-lg border p-3 text-sm">
                           <p>
                              {active.width ?? '—'} × {active.height ?? '—'} ·{' '}
                              {formatBytes(active.size)} · {active.mime}
                           </p>
                           <p className="mt-1 break-all text-muted-foreground">
                              {active.url}
                           </p>
                           <p className="mt-1">
                              منبع:{' '}
                              {active.provider === 'blob'
                                 ? 'Blob'
                                 : 'Cloudinary'}{' '}
                              ·{' '}
                              {new Date(active.uploadedAt).toLocaleDateString(
                                 'fa-IR'
                              )}
                           </p>
                        </div>
                        <section>
                           <h3 className="mb-2 font-medium">
                              محل‌های استفاده ({usage.length})
                           </h3>
                           {usage.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                 در حال حاضر استفاده‌ای ثبت نشده است.
                              </p>
                           ) : (
                              <ul className="space-y-2">
                                 {usage.map((item) => (
                                    <li key={`${item.kind}:${item.id}`}>
                                       <a
                                          className="text-sm text-primary underline"
                                          href={item.href}
                                       >
                                          {item.label} — {item.kind}
                                       </a>
                                    </li>
                                 ))}
                              </ul>
                           )}
                        </section>
                        {canDelete && (
                           <Button
                              variant="destructive"
                              onClick={() => {
                                 setConfirmAction('remove')
                              }}
                           >
                              حذف نرم رسانه
                           </Button>
                        )}
                     </div>
                  </DialogPrimitive.Content>
               </DialogPrimitive.Portal>
            )}
         </DialogPrimitive.Root>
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
                  case 'purge': {
                     void purgeExpired()
                     break
                  }
                  case 'bulk-delete': {
                     void bulkAction('delete')
                     break
                  }
                  case 'remove': {
                     void removeActive()
                     break
                  }
               }
            }}
         />
      </main>
   )
}

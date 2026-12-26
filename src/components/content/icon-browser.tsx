'use client'

import { Button } from '@/components/admin/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { searchIconNames } from '@/lib/icon-search'
import {
   type ContentIconName,
   customIconUrl,
   customIconValue,
   lucideIconValue,
   parseIconValue,
} from '@/lib/icon-value'
import { cn } from '@/lib/utils'
import { DynamicIcon, iconNames } from 'lucide-react/dynamic'
import { useTranslations } from 'next-intl'
import type { ComponentProps } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { ContentIcon } from './content-icon'

type LucideName = ComponentProps<typeof DynamicIcon>['name']

/**
 * The icon browser dialog body. Loaded lazily by `IconPicker`, so lucide's
 * dynamic-import map and the full icon catalogue never enter the bundle of
 * pages that merely show a picker trigger. The grid paginates (120 at a
 * time) and each rendered icon is its own tiny chunk.
 */

const ICON_BROWSER_NAMESPACE = 'iconBrowser'
const PAGE_SIZE = 120
const RECENT_KEY = 'avaluna-icon-recent'
const MAX_RECENT = 24

type Tab = 'lucide' | 'custom' | 'upload'

interface CustomIconItem {
   id: string
   name: string
   viewBox: string
   bytes: number
}

function readRecent(): string[] {
   try {
      const raw = localStorage.getItem(RECENT_KEY)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed)
         ? parsed.filter((item): item is string => typeof item === 'string')
         : []
   } catch {
      return []
   }
}

function rememberRecent(value: string) {
   try {
      const next = [
         value,
         ...readRecent().filter((item) => item !== value),
      ].slice(0, MAX_RECENT)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
   } catch {
      /* private mode — recent is a nicety, not state */
   }
}

export function IconBrowser({
   value,
   onSelect,
}: Readonly<{
   value: ContentIconName
   onSelect: (value: ContentIconName) => void
}>) {
   const t = useTranslations(ICON_BROWSER_NAMESPACE)
   const [tab, setTab] = useState<Tab>('lucide')
   const [query, setQuery] = useState('')
   const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
   const [previewSize, setPreviewSize] = useState(24)
   const [recent] = useState<string[]>(() => readRecent())
   const [customIcons, setCustomIcons] = useState<CustomIconItem[]>([])
   const [customLoaded, setCustomLoaded] = useState(false)
   const [uploadName, setUploadName] = useState('')
   const [uploadSvg, setUploadSvg] = useState('')
   const [uploading, setUploading] = useState(false)
   const [uploadError, setUploadError] = useState(false)
   const fileInputRef = useRef<HTMLInputElement>(null)

   useEffect(() => {
      if (tab !== 'custom' || customLoaded) return
      fetch('/api/admin/icons')
         .then((response) => (response.ok ? response.json() : { icons: [] }))
         .then((data: { icons?: CustomIconItem[] }) => {
            setCustomIcons(data.icons ?? [])
            setCustomLoaded(true)
         })
         .catch(() => {
            setCustomLoaded(true)
         })
   }, [tab, customLoaded])

   const results = useMemo(() => searchIconNames(iconNames, query), [query])
   const visible = results.slice(0, visibleCount)
   const selected = parseIconValue(value)

   const choose = (next: ContentIconName) => {
      rememberRecent(next)
      onSelect(next)
   }

   const handleFile = async (file: File | undefined) => {
      if (!file) return
      setUploadError(false)
      const text = await file.text()
      setUploadSvg(text)
      if (!uploadName) {
         setUploadName(file.name.replace(/\.svg$/i, '').slice(0, 80))
      }
   }

   const handleUpload = async () => {
      setUploading(true)
      setUploadError(false)
      try {
         const response = await fetch('/api/admin/icons', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               name: uploadName || 'icon',
               svg: uploadSvg,
            }),
         })
         if (!response.ok) throw new Error('upload failed')
         const data = (await response.json()) as { icon: CustomIconItem }
         setCustomIcons((previous) => [data.icon, ...previous])
         setCustomLoaded(true)
         choose(customIconValue(data.icon.id))
      } catch {
         setUploadError(true)
      } finally {
         setUploading(false)
      }
   }

   const deleteCustom = async (id: string) => {
      const response = await fetch(
         `/api/admin/icons?id=${encodeURIComponent(id)}`,
         {
            method: 'DELETE',
         }
      ).catch(() => null)
      if (response?.ok) {
         setCustomIcons((previous) => previous.filter((icon) => icon.id !== id))
      }
   }

   const tabButton = (id: Tab, label: string) => (
      <ButtonBase
         type="button"
         onClick={() => {
            setTab(id)
         }}
         aria-pressed={tab === id}
         className={cn(
            'min-h-11 rounded-full px-4 text-sm font-medium transition-colors',
            tab === id
               ? 'bg-accent text-accent-foreground'
               : 'bg-muted/60 text-muted-foreground hover:bg-muted'
         )}
      >
         {label}
      </ButtonBase>
   )

   return (
      <div className="flex min-h-0 flex-col gap-4">
         <div className="flex flex-wrap items-center gap-2">
            {tabButton('lucide', t('tabLucide'))}
            {tabButton('custom', t('tabCustom'))}
            {tabButton('upload', t('tabUpload'))}
            <span className="ms-auto inline-flex items-center gap-1" dir="ltr">
               {[20, 24, 32].map((size) => (
                  <ButtonBase
                     key={size}
                     type="button"
                     onClick={() => {
                        setPreviewSize(size)
                     }}
                     aria-pressed={previewSize === size}
                     className={cn(
                        'min-h-9 rounded-full px-2.5 text-xs',
                        previewSize === size
                           ? 'bg-accent text-accent-foreground'
                           : 'bg-muted/60 text-muted-foreground'
                     )}
                  >
                     {size}
                  </ButtonBase>
               ))}
            </span>
         </div>

         {tab === 'lucide' && (
            <>
               <ControlInput
                  value={query}
                  onChange={(event) => {
                     setQuery(event.target.value)
                     setVisibleCount(PAGE_SIZE)
                  }}
                  placeholder={t('searchPlaceholder')}
                  aria-label={t('searchPlaceholder')}
                  className="min-h-11 w-full rounded-2xl border-transparent bg-muted/60 px-4 text-sm shadow-none outline-none focus:bg-accent focus:text-accent-foreground"
               />
               {!query && recent.length > 0 && (
                  <div>
                     <p className="mb-2 text-xs font-medium text-muted-foreground">
                        {t('recent')}
                     </p>
                     <div className="flex flex-wrap gap-1.5">
                        {recent.map((item) => (
                           <ButtonBase
                              key={item}
                              type="button"
                              title={item}
                              onClick={() => {
                                 choose(item as ContentIconName)
                              }}
                              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-muted/60 hover:bg-accent hover:text-accent-foreground"
                           >
                              <ContentIcon name={item as ContentIconName} />
                           </ButtonBase>
                        ))}
                     </div>
                  </div>
               )}
               <p className="text-xs text-muted-foreground">
                  {t('results', { count: results.length })}
               </p>
               {results.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                     {t('noResults')}
                  </p>
               ) : (
                  <div className="grid max-h-[46vh] grid-cols-4 gap-1.5 overflow-y-auto pe-1 sm:grid-cols-6">
                     {visible.map((name) => {
                        const isSelected =
                           selected.kind === 'lucide' && selected.name === name
                        return (
                           <ButtonBase
                              key={name}
                              type="button"
                              title={name}
                              aria-pressed={isSelected}
                              onClick={() => {
                                 choose(lucideIconValue(name))
                              }}
                              className={cn(
                                 'flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 transition-colors',
                                 isSelected
                                    ? 'bg-accent text-accent-foreground'
                                    : 'bg-muted/40 hover:bg-accent hover:text-accent-foreground'
                              )}
                           >
                              <DynamicIcon
                                 name={name as LucideName}
                                 width={previewSize}
                                 height={previewSize}
                                 aria-hidden="true"
                              />
                              <span
                                 dir="ltr"
                                 className="w-full truncate text-center text-2xs leading-tight opacity-70"
                              >
                                 {name}
                              </span>
                           </ButtonBase>
                        )
                     })}
                  </div>
               )}
               {visibleCount < results.length && (
                  <Button
                     type="button"
                     variant="secondary"
                     onClick={() => {
                        setVisibleCount((count) => count + PAGE_SIZE)
                     }}
                  >
                     {t('loadMore')}
                  </Button>
               )}
            </>
         )}

         {tab === 'custom' && (
            <>
               {customLoaded && customIcons.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                     {t('customEmpty')}
                  </p>
               ) : (
                  <div className="grid max-h-[46vh] grid-cols-4 gap-1.5 overflow-y-auto pe-1 sm:grid-cols-6">
                     {customIcons.map((icon) => {
                        const isSelected =
                           selected.kind === 'custom' && selected.id === icon.id
                        return (
                           <div
                              key={icon.id}
                              className={cn(
                                 'group relative flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2',
                                 isSelected
                                    ? 'bg-accent text-accent-foreground'
                                    : 'bg-muted/40'
                              )}
                           >
                              <ButtonBase
                                 type="button"
                                 title={icon.name}
                                 aria-pressed={isSelected}
                                 onClick={() => {
                                    choose(customIconValue(icon.id))
                                 }}
                                 className="flex flex-col items-center gap-1.5"
                              >
                                 {/* eslint-disable-next-line @next/next/no-img-element -- sanitized SVG icon */}
                                 <img
                                    src={customIconUrl(icon.id)}
                                    alt=""
                                    aria-hidden="true"
                                    width={previewSize}
                                    height={previewSize}
                                 />
                                 <span className="w-full truncate text-center text-2xs leading-tight opacity-70">
                                    {icon.name}
                                 </span>
                              </ButtonBase>
                              <ButtonBase
                                 type="button"
                                 aria-label={t('deleteCustom')}
                                 title={t('deleteCustom')}
                                 onClick={() => void deleteCustom(icon.id)}
                                 className="absolute end-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/80 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                              >
                                 ×
                              </ButtonBase>
                           </div>
                        )
                     })}
                  </div>
               )}
            </>
         )}

         {tab === 'upload' && (
            <div className="flex flex-col gap-3">
               <p className="text-sm leading-7 text-muted-foreground">
                  {t('uploadHint')}
               </p>
               <ControlInput
                  ref={fileInputRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  className="sr-only"
                  aria-label={t('tabUpload')}
                  onChange={(event) => void handleFile(event.target.files?.[0])}
               />
               <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
               >
                  {t('tabUpload')}
               </Button>
               {uploadSvg && (
                  <>
                     <label className="flex flex-col gap-1.5 text-sm">
                        {t('uploadName')}
                        <ControlInput
                           value={uploadName}
                           onChange={(event) => {
                              setUploadName(event.target.value)
                           }}
                           className="min-h-11 rounded-2xl border-transparent bg-muted/60 px-4 text-sm shadow-none outline-none focus:bg-accent focus:text-accent-foreground"
                        />
                     </label>
                     {uploadError && (
                        <p role="alert" className="text-sm text-destructive">
                           {t('uploadError')}
                        </p>
                     )}
                     <Button
                        type="button"
                        disabled={uploading}
                        onClick={() => void handleUpload()}
                     >
                        {uploading ? t('uploading') : t('uploadButton')}
                     </Button>
                  </>
               )}
            </div>
         )}

         <Button
            type="button"
            variant="ghost"
            onClick={() => {
               choose('none')
            }}
            aria-pressed={value === 'none'}
         >
            {t('none')}
         </Button>
      </div>
   )
}

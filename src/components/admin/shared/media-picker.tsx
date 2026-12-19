'use client'

import { Button } from '@/components/admin/ui/button'
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
} from '@/components/admin/ui/dialog'
import { Input } from '@/components/admin/ui/input'
import { ImagesIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

interface MediaAsset {
   url: string
   name: string
   uploadedAt: string
   size: number
}

type MediaSource = 'blob' | 'cloudinary'

interface MediaPickerProps {
   compact?: boolean
   disabled?: boolean
   onSelect: (url: string) => void
}

/** An admin-only browser for previously uploaded, allowlisted image assets. */
export function MediaPicker({
   compact = false,
   disabled,
   onSelect,
}: Readonly<MediaPickerProps>) {
   const t = useTranslations('common')
   const [open, setOpen] = useState(false)
   const [sources, setSources] = useState<MediaSource[]>([])
   const [source, setSource] = useState<MediaSource | null>(null)
   const [assets, setAssets] = useState<MediaAsset[]>([])
   const [cursor, setCursor] = useState<string | null>(null)
   const [query, setQuery] = useState('')
   const [loading, setLoading] = useState(false)
   const [error, setError] = useState(false)
   const requestSequence = useRef(0)

   useEffect(() => {
      if (!open) return
      let active = true
      setLoading(true)
      setError(false)
      void fetch('/api/admin/media', { cache: 'no-store' })
         .then(async (response) => {
            if (!response.ok) throw new Error('MEDIA_SOURCES_FAILED')
            return (await response.json()) as { sources: MediaSource[] }
         })
         .then((result) => {
            if (!active) return
            setSources(result.sources)
            setSource((current) =>
               current && result.sources.includes(current)
                  ? current
                  : (result.sources[0] ?? null)
            )
         })
         .catch(() => {
            if (active) setError(true)
         })
         .finally(() => {
            if (active) setLoading(false)
         })
      return () => {
         active = false
      }
   }, [open])

   const loadAssets = useCallback(
      async (selectedSource: MediaSource, nextCursor?: string | null) => {
         const requestId = ++requestSequence.current
         setLoading(true)
         setError(false)
         try {
            const params = new URLSearchParams({ source: selectedSource })
            if (nextCursor) params.set('cursor', nextCursor)
            const response = await fetch(`/api/admin/media?${params}`, {
               cache: 'no-store',
            })
            if (!response.ok) throw new Error('MEDIA_LIBRARY_FAILED')
            const result = (await response.json()) as {
               assets: MediaAsset[]
               nextCursor: string | null
            }
            if (requestId !== requestSequence.current) return
            setAssets((current) =>
               nextCursor ? [...current, ...result.assets] : result.assets
            )
            setCursor(result.nextCursor)
         } catch {
            if (requestId === requestSequence.current) setError(true)
         } finally {
            if (requestId === requestSequence.current) setLoading(false)
         }
      },
      []
   )

   useEffect(() => {
      if (!open || !source) return
      setAssets([])
      setCursor(null)
      void loadAssets(source)
   }, [loadAssets, open, source])

   const filteredAssets = useMemo(() => {
      const normalized = query.trim().toLocaleLowerCase()
      if (!normalized) return assets
      return assets.filter((asset) =>
         `${asset.name} ${asset.url}`.toLocaleLowerCase().includes(normalized)
      )
   }, [assets, query])

   return (
      <>
         <Button
            type="button"
            variant="outline"
            size={compact ? 'icon' : 'sm'}
            disabled={disabled}
            aria-label={compact ? t('mediaLibrary') : undefined}
            title={compact ? t('mediaLibrary') : undefined}
            onClick={() => setOpen(true)}
         >
            {compact ? (
               <ImagesIcon className="size-4" aria-hidden="true" />
            ) : (
               t('mediaLibrary')
            )}
         </Button>
         <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-4xl">
               <DialogHeader>
                  <DialogTitle>{t('mediaLibrary')}</DialogTitle>
                  <DialogDescription>
                     {t('mediaLibraryDescription')}
                  </DialogDescription>
               </DialogHeader>
               {sources.length > 1 ? (
                  <div
                     className="flex flex-wrap gap-2"
                     role="group"
                     aria-label={t('mediaLibrarySources')}
                  >
                     {sources.map((item) => (
                        <Button
                           key={item}
                           type="button"
                           size="sm"
                           variant={source === item ? 'default' : 'outline'}
                           aria-pressed={source === item}
                           onClick={() => setSource(item)}
                        >
                           {t(
                              item === 'blob'
                                 ? 'mediaLibraryProviderBlob'
                                 : 'mediaLibraryProviderCloudinary'
                           )}
                        </Button>
                     ))}
                  </div>
               ) : null}
               <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('mediaLibrarySearch')}
                  aria-label={t('mediaLibrarySearch')}
               />
               {error ? (
                  <p role="alert" className="text-sm text-destructive">
                     {t('mediaLibraryError')}
                  </p>
               ) : null}
               {loading && assets.length === 0 ? (
                  <p
                     role="status"
                     className="py-8 text-center text-sm text-muted-foreground"
                  >
                     {t('loading')}
                  </p>
               ) : null}
               {!loading && !error && sources.length === 0 ? (
                  <p
                     role="status"
                     className="py-8 text-center text-sm text-muted-foreground"
                  >
                     {t('mediaLibraryUnavailable')}
                  </p>
               ) : null}
               {!loading &&
               !error &&
               sources.length > 0 &&
               filteredAssets.length === 0 ? (
                  <p
                     role="status"
                     className="py-8 text-center text-sm text-muted-foreground"
                  >
                     {t('mediaLibraryEmpty')}
                  </p>
               ) : null}
               {filteredAssets.length > 0 ? (
                  <div className="grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
                     {filteredAssets.map((asset) => (
                        <button
                           key={asset.url}
                           type="button"
                           className="group overflow-hidden rounded-lg border border-border bg-card text-start transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                           onClick={() => {
                              onSelect(asset.url)
                              setOpen(false)
                           }}
                           aria-label={`${t('mediaLibrarySelect')} ${asset.name}`}
                        >
                           <span className="relative block aspect-square bg-secondary">
                              <Image
                                 src={asset.url}
                                 alt=""
                                 fill
                                 unoptimized
                                 sizes="(min-width: 768px) 20vw, 45vw"
                                 className="object-cover transition-transform group-hover:scale-105"
                              />
                           </span>
                           <span
                              className="block truncate p-2 text-xs"
                              dir="ltr"
                           >
                              {asset.name}
                           </span>
                        </button>
                     ))}
                  </div>
               ) : null}
               {cursor && source ? (
                  <div className="flex justify-center">
                     <Button
                        type="button"
                        variant="outline"
                        disabled={loading}
                        onClick={() => void loadAssets(source, cursor)}
                     >
                        {loading ? t('loading') : t('mediaLibraryLoadMore')}
                     </Button>
                  </div>
               ) : null}
            </DialogContent>
         </Dialog>
      </>
   )
}

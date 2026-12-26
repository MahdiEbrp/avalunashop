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
import { ButtonBase } from '@/components/ui/button-base'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { ImagesIcon, SearchIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const API_ADMIN_MEDIA = '/api/admin/media' as const
const MEDIA_SOURCES_FAILED_2 = 'MEDIA_SOURCES_FAILED' as const
const Q_IF_SEARCH_TERM_PARAMS_S = 'q' as const
const CURSOR = 'cursor' as const
const MEDIA_LIBRARY_FAILED_2 = 'MEDIA_LIBRARY_FAILED' as const
const ICON = 'icon' as const
const SM_SIZE_COMPACT_ICON = 'sm' as const
const DEFAULT = 'default' as const
const OUTLINE = 'outline' as const
const BLOB = 'blob' as const
const MEDIA_LIBRARY_PROVIDER_BLOB = 'mediaLibraryProviderBlob' as const
const MEDIA_LIBRARY_PROVIDER_CLOUDINARY =
   'mediaLibraryProviderCloudinary' as const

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

function useMediaSources(open: boolean) {
   const [sources, setSources] = useState<MediaSource[]>([])
   const [source, setSource] = useState<MediaSource | null>(null)
   const [loading, setLoading] = useState(false)
   const [error, setError] = useState(false)

   useEffect(() => {
      if (!open) return
      let active = true
      const timeout = globalThis.setTimeout(() => {
         setLoading(true)
         setError(false)
         void fetch(API_ADMIN_MEDIA, { cache: FETCH_CACHE_NO_STORE })
            .then(async (response) => {
               if (!response.ok) throw new Error(MEDIA_SOURCES_FAILED_2)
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
      }, 0)
      return () => {
         active = false
         globalThis.clearTimeout(timeout)
      }
   }, [open])

   return {
      sources,
      source,
      setSource,
      loadingSources: loading,
      sourceError: error,
   }
}

/** An admin-only browser for previously uploaded, allowlisted image assets. */
// eslint-disable-next-line sonarjs/cognitive-complexity -- Keep the picker dialog's accessible empty, loading, and result states together.
export function MediaPicker({
   compact = false,
   disabled,
   onSelect,
}: Readonly<MediaPickerProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   const [open, setOpen] = useState(false)
   const { sources, source, setSource, loadingSources, sourceError } =
      useMediaSources(open)
   const [assets, setAssets] = useState<MediaAsset[]>([])
   const [cursor, setCursor] = useState<string | null>(null)
   const [query, setQuery] = useState('')
   const [appliedQuery, setAppliedQuery] = useState('')
   const [loading, setLoading] = useState(false)
   const [error, setError] = useState(false)
   const requestSequence = useRef(0)

   const loadAssets = useCallback(
      async (
         selectedSource: MediaSource,
         nextCursor?: string | null,
         searchTerm = ''
      ) => {
         const requestId = ++requestSequence.current
         setLoading(true)
         setError(false)
         try {
            const params = new URLSearchParams({ source: selectedSource })
            if (searchTerm) params.set(Q_IF_SEARCH_TERM_PARAMS_S, searchTerm)
            if (nextCursor) params.set(CURSOR, nextCursor)
            const formatApiAdminMediaParams = () => {
               const formatted = `/api/admin/media?${params}` as const
               return formatted
            }
            const response = await fetch(formatApiAdminMediaParams(), {
               cache: FETCH_CACHE_NO_STORE,
            })
            if (!response.ok) throw new Error(MEDIA_LIBRARY_FAILED_2)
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
      const timeout = globalThis.setTimeout(() => {
         void loadAssets(source, null, appliedQuery)
      }, 0)
      return () => {
         globalThis.clearTimeout(timeout)
      }
   }, [loadAssets, open, source, appliedQuery])

   const filteredAssets = useMemo(() => {
      const normalized = query.trim().toLocaleLowerCase()
      if (!normalized) return assets
      return assets.filter((asset) => {
         const formatAssetNameAssetUrl = () => {
            const formatted = `${asset.name} ${asset.url}` as const
            return formatted
         }
         return formatAssetNameAssetUrl()
            .toLocaleLowerCase()
            .includes(normalized)
      })
   }, [assets, query])

   return (
      <>
         <Button
            type="button"
            variant="outline"
            size={compact ? ICON : SM_SIZE_COMPACT_ICON}
            disabled={disabled}
            className="min-h-11"
            aria-label={compact ? t('mediaLibrary') : undefined}
            title={compact ? t('mediaLibrary') : undefined}
            onClick={() => {
               setOpen(true)
            }}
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
                           variant={source === item ? DEFAULT : OUTLINE}
                           aria-pressed={source === item}
                           onClick={() => {
                              setSource(item)
                           }}
                        >
                           {t(
                              item === BLOB
                                 ? MEDIA_LIBRARY_PROVIDER_BLOB
                                 : MEDIA_LIBRARY_PROVIDER_CLOUDINARY
                           )}
                        </Button>
                     ))}
                  </div>
               ) : null}
               <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                     event.preventDefault()
                     setAppliedQuery(query.trim())
                  }}
               >
                  <Input
                     value={query}
                     onChange={(event) => {
                        setQuery(event.target.value)
                     }}
                     placeholder={t('mediaLibrarySearch')}
                     aria-label={t('mediaLibrarySearch')}
                  />
                  <Button
                     type="submit"
                     variant="outline"
                     aria-label={t('mediaLibrarySearch')}
                  >
                     <SearchIcon className="size-4" aria-hidden="true" />
                  </Button>
               </form>
               {error || sourceError ? (
                  <p role="alert" className="text-sm text-destructive">
                     {t('mediaLibraryError')}
                  </p>
               ) : null}
               {(loading || loadingSources) && assets.length === 0 ? (
                  <p
                     role="status"
                     className="py-8 text-center text-sm text-muted-foreground"
                  >
                     {t('loading')}
                  </p>
               ) : null}
               {!loading &&
               !loadingSources &&
               !error &&
               sources.length === 0 ? (
                  <p
                     role="status"
                     className="py-8 text-center text-sm text-muted-foreground"
                  >
                     {t('mediaLibraryUnavailable')}
                  </p>
               ) : null}
               {!loading &&
               !loadingSources &&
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
                     {filteredAssets.map((asset) => {
                        const formatTMediaLibrarySelectAssetName = () => {
                           const formatted =
                              `${t('mediaLibrarySelect')} ${asset.name}` as const
                           return formatted
                        }
                        return (
                           <ButtonBase
                              key={asset.url}
                              type="button"
                              className="group overflow-hidden rounded-lg border border-border bg-card text-start transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={() => {
                                 onSelect(asset.url)
                                 setOpen(false)
                              }}
                              aria-label={formatTMediaLibrarySelectAssetName()}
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
                           </ButtonBase>
                        )
                     })}
                  </div>
               ) : null}
               {cursor && source ? (
                  <div className="flex justify-center">
                     <Button
                        type="button"
                        variant="outline"
                        disabled={loading}
                        onClick={() => {
                           void loadAssets(source, cursor, appliedQuery)
                        }}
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

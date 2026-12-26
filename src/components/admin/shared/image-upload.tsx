'use client'

import { Button } from '@/components/admin/ui/button'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ControlInput } from '@/components/ui/control-input'
import { useIsClient } from '@/hooks/use-is-client'
import {
   ALLOWED_IMAGE_FORMATS,
   MAX_UPLOAD_FILE_BYTES,
   isBlobUploadConfigured,
   isCloudinaryUploadConfigured,
   isSafeMediaUrl,
} from '@/lib/media-url'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { uploadErrorMessage, uploadImageToBlob } from '@/lib/upload-blob'
import hardcodeMessages from '@/message/fa.json'
import { ImagePlus, Trash } from 'lucide-react'
import { CldUploadWidget } from 'next-cloudinary'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Image from 'next/image'
import {
   type CSSProperties,
   type Ref,
   useEffect,
   useRef,
   useState,
} from 'react'

const COMMA_SEPARATOR = ',' as const
const CLOUDINARY = 'cloudinary' as const
const BLOB = 'blob' as const
const API_ADMIN_UPLOADS_SOURCES = '/api/admin/uploads/sources' as const
const UPLOAD_FAILED_2 = 'UPLOAD_FAILED' as const
const API_ADMIN_MEDIA_REGISTER = '/api/admin/media/register' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_shared_image_upload' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface ImageUploadProps {
   disabled?: boolean
   onChange: (value: string) => void
   onRemove?: (value: string) => void
   value: string[]
   /** Render the built-in thumbnail row. Pass false when the caller renders its own. */
   showGallery?: boolean
   /** Restrict the uploader to the library's currently selected destination. */
   source?: 'blob' | 'cloudinary'
   /** Allow multiple files in the Cloudinary widget; form fields keep a single selection. */
   multiple?: boolean
   /** Optional alternate trigger for the media library's empty state. */
   triggerRef?: Ref<HTMLButtonElement>
}

const WIDGET_OPTIONS = {
   sources: ['local'] as 'local'[],
   resourceType: 'image' as const,
   clientAllowedFormats: [...ALLOWED_IMAGE_FORMATS],
   maxFileSize: MAX_UPLOAD_FILE_BYTES,
}

const ACCEPT = ALLOWED_IMAGE_FORMATS.map((format) => {
   const formatLine60 = () => {
      const formatted = `.${format}` as const
      return formatted
   }
   return formatLine60()
}).join(COMMA_SEPARATOR)

type Source = 'blob' | 'cloudinary'

function availableSources(
   blobReady: boolean,
   cloudinaryReady: boolean,
   restrictedSource?: Source
): Source[] {
   return [
      ...(blobReady && restrictedSource !== CLOUDINARY
         ? ([BLOB] as Source[])
         : []),
      ...(cloudinaryReady && restrictedSource !== BLOB
         ? ([CLOUDINARY] as Source[])
         : []),
   ]
}

/* Which destinations exist is a server fact: `BLOB_READ_WRITE_TOKEN` is a
   secret and Next strips it from this bundle, so reading `process.env` here
   answered "no Blob" for every deployment that had one. Asked once, on
   mount; `null` means "not answered yet". */
function useConfiguredSources() {
   const [configured, setConfigured] = useState<{
      blob: boolean
      cloudinary: boolean
   } | null>(null)

   useEffect(() => {
      let active = true

      void (async () => {
         try {
            const response = await fetch(API_ADMIN_UPLOADS_SOURCES)
            if (!response.ok) {
               if (active) setConfigured({ blob: false, cloudinary: false })
               return
            }
            const sources = (await response.json()) as {
               blob?: boolean
               cloudinary?: boolean
            }
            if (!active) return
            setConfigured({
               blob: Boolean(sources.blob),
               cloudinary: Boolean(sources.cloudinary),
            })
         } catch {
            /* A failed probe settles as unconfigured rather than leaving the
               neutral checking state up forever. */
            if (active) setConfigured({ blob: false, cloudinary: false })
         }
      })()

      return () => {
         active = false
      }
   }, [])

   return configured
}

function UploadProgress({ percent }: Readonly<{ percent: number }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   return (
      <div className="w-full min-w-40">
         <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t('uploadProgress', { percent })}
            className="h-2 overflow-hidden rounded-full bg-muted"
         >
            <div
               className="h-full w-(--upload-progress) rounded-full bg-primary transition-all"
               style={
                  { '--upload-progress': `${percent}%` } as CSSProperties
               }
            />
         </div>
         <p className="mt-1 text-xs text-muted-foreground">
            {t('uploadProgress', { percent })}
         </p>
      </div>
   )
}

function UploadGallery({
   value,
   onRemove,
}: Readonly<{
   value: string[]
   onRemove?: (url: string) => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   return (
      <div className="mb-4 flex flex-wrap items-center gap-4">
         {value.map((url) => (
            <div
               key={url}
               className="relative h-40 w-40 max-w-full overflow-hidden rounded-md sm:h-50 sm:w-50"
            >
               <div className="absolute end-2 top-2 z-10">
                  <Button
                     type="button"
                     onClick={() => {
                        onRemove?.(url)
                     }}
                     variant="destructive"
                     size="sm"
                  >
                     <Trash className="h-4" />
                  </Button>
               </div>
               <Image
                  fill
                  sizes="(min-width: 1000px) 30vw, 50vw"
                  className="object-cover"
                  alt={t('uploadedImageAlt')}
                  src={url}
               />
            </div>
         ))}
      </div>
   )
}

function SourcePicker({
   sources,
   activeSource,
   onSelect,
}: Readonly<{
   sources: Source[]
   activeSource: Source
   onSelect: (source: Source) => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   return (
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
         <span>{t('uploadChooseSource')}</span>
         <Select
            value={activeSource}
            onValueChange={(value) => {
               onSelect(value as Source)
            }}
         >
            <SelectTrigger
               aria-label={t('uploadChooseSource')}
               className="min-h-10 w-auto border-transparent bg-muted/60 px-2.5 text-xs shadow-none focus:bg-muted focus:ring-0 focus:ring-offset-0"
            >
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               {sources.map((source) => (
                  <SelectItem key={source} value={source}>
                     {source === BLOB
                        ? t('uploadSourceBlob')
                        : t('uploadSourceCloudinary')}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
      </label>
   )
}

/* The browser only sends the provider-signed identity. The server verifies
   Cloudinary's signature and re-reads the resource before registering it. */
async function registerCloudinaryUpload(
   result: unknown,
   onChange: (url: string) => void,
   onError: (message: string | null) => void
) {
   const info = (
      result as
         | {
              info?: {
                 public_id?: string
                 version?: number
                 signature?: string
              }
           }
         | undefined
   )?.info
   if (!info?.public_id || !info.version || !info.signature) {
      onError(uploadErrorMessage(UPLOAD_FAILED_2))
      return
   }

   try {
      const response = await fetch(API_ADMIN_MEDIA_REGISTER, {
         method: HTTP_POST_METHOD,
         headers: { 'content-type': JSON_CONTENT_TYPE },
         body: JSON.stringify({
            public_id: info.public_id,
            version: info.version,
            signature: info.signature,
         }),
      })
      if (!response.ok) throw new Error(UPLOAD_FAILED_2)
      const asset = (await response.json()) as { url?: unknown }
      if (typeof asset.url !== 'string' || !isSafeMediaUrl(asset.url)) {
         throw new Error(UPLOAD_FAILED_2)
      }
      onError(null)
      onChange(asset.url)
   } catch {
      onError(uploadErrorMessage(UPLOAD_FAILED_2))
   }
}

async function uploadPickedFile(
   files: FileList | null,
   input: HTMLInputElement,
   callbacks: {
      onChange: (url: string) => void
      setUploadError: (message: string | null) => void
      setUploading: (value: boolean) => void
      setUploadPercent: (value: number | null) => void
   }
) {
   const file = files?.[0]
   /* Cancelling the picker fires `change` with an empty list. */
   if (!file) return

   callbacks.setUploadError(null)
   callbacks.setUploading(true)
   callbacks.setUploadPercent(0)

   try {
      const result = await uploadImageToBlob(file, undefined, (percent) => {
         callbacks.setUploadPercent(Math.round(percent))
      })
      if (result.ok) {
         if (isSafeMediaUrl(result.url)) callbacks.onChange(result.url)
         else callbacks.setUploadError(uploadErrorMessage(UPLOAD_FAILED_2))
      } else {
         callbacks.setUploadError(uploadErrorMessage(result.message))
      }
   } finally {
      callbacks.setUploading(false)
      callbacks.setUploadPercent(null)
      /* Reset so picking the same file twice still fires `change`. */
      input.value = ''
   }
}

function SourceState({
   checking,
   unavailable,
}: Readonly<{ checking: boolean; unavailable: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   if (checking) {
      return (
         <Button
            type="button"
            disabled
            variant="outline"
            className="flex gap-2"
            aria-busy="true"
         >
            <ImagePlus className="h-4" />
            <p>{t('uploadChecking')}</p>
         </Button>
      )
   }
   if (unavailable) {
      return (
         <Button
            type="button"
            disabled
            variant="outline"
            className="flex gap-2"
            title={runtimeT('titleLine280')}
         >
            <ImagePlus className="h-4" />
            <p>{t('uploadUnavailable')}</p>
         </Button>
      )
   }
   return null
}

function resolveActiveSource(
   restricted: Source | undefined,
   sources: Source[],
   preferred: Source
): Source {
   if (restricted) return restricted
   return sources.includes(preferred) || sources.length === 0
      ? preferred
      : sources[0]
}

const ImageUpload: React.FC<ImageUploadProps> = ({
   disabled,
   onChange,
   onRemove,
   value,
   showGallery = true,
   source: restrictedSource,
   multiple = false,
   triggerRef,
}) => {
   const t = useTranslations(MESSAGE_NAMESPACE.common)
   const isMounted = useIsClient()
   const fileInput = useRef<HTMLInputElement>(null)
   const [uploading, setUploading] = useState(false)
   const [uploadPercent, setUploadPercent] = useState<number | null>(null)
   /* Blob first: it is the deployment's own storage, so an operator who has
      added it should not have to switch per upload. */
   const [uploadSource, setUploadSource] = useState<Source>(BLOB)
   const [uploadError, setUploadError] = useState<string | null>(null)
   const configured = useConfiguredSources()

   const onCloudinaryUpload = (result: unknown): void => {
      void registerCloudinaryUpload(result, onChange, setUploadError)
   }

   /* Which destination the button uses. Blob is the default when the server
      has its token — it is the deployment's own storage — and Cloudinary stays
      for installations that already have a cloud configured. */
   const blobReady = configured?.blob ?? isBlobUploadConfigured()
   const cloudinaryReady =
      configured?.cloudinary ?? isCloudinaryUploadConfigured()
   const sources = availableSources(
      blobReady,
      cloudinaryReady,
      restrictedSource
   )
   /* A stored preference for a source that is no longer configured would
      render the picker over nothing. */
   const activeSource = resolveActiveSource(
      restrictedSource,
      sources,
      uploadSource
   )

   /* The server has no storage to inspect, so the first paint is nothing at
      all and hydration decides; `useIsClient`'s contract is covered by
      `tests/unit/hooks/hooks.test.tsx`. Rendering a disabled button here would
      flash "unavailable" on every page that has an uploader. */
   /* v8 ignore next 3 */
   if (!isMounted) {
      return null
   }

   const onFilesPicked = (files: FileList | null, input: HTMLInputElement) =>
      uploadPickedFile(files, input, {
         onChange,
         setUploadError,
         setUploading,
         setUploadPercent,
      })


   /* Storage status is a server fact still in flight: a neutral checking
      state, never the "upload disabled" alarm that used to flash on every
      form load before the probe answered. */
   const checkingSources = configured === null && sources.length === 0

   return (
      <div>
         {showGallery && (
            <UploadGallery value={value} onRemove={onRemove} />
         )}

         <SourceState
            checking={checkingSources}
            unavailable={!checkingSources && sources.length === 0}
         />
         {sources.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
               {sources.length > 1 ? (
                  <SourcePicker
                     sources={sources}
                     activeSource={activeSource}
                     onSelect={setUploadSource}
                  />
               ) : null}

               {activeSource === BLOB ? (
                  <>
                     {/* The bytes go browser → Vercel Blob; only the token
                        request touches this app. `capture`-free file input
                        rather than a widget: the browser can resume nothing,
                        but it also loads no third-party script. */}
                     <ControlInput
                        ref={fileInput}
                        type="file"
                        accept={ACCEPT}
                        className="hidden"
                        onChange={(event) => {
                           void onFilesPicked(event.target.files, event.target)
                        }}
                     />
                     <Button
                        type="button"
                        disabled={disabled || uploading}
                        variant="outline"
                        className="flex gap-2"
                        onClick={() => fileInput.current?.click()}
                     >
                        <ImagePlus className="h-4" />
                        <p>{uploading ? t('uploading') : t('uploadImage')}</p>
                     </Button>
                  </>
               ) : (
                  <CldUploadWidget
                     onSuccess={onCloudinaryUpload}
                     signatureEndpoint="/api/admin/uploads/sign"
                     options={{ ...WIDGET_OPTIONS, multiple }}
                  >
                     {({ open }) => {
                        const onClick = () => {
                           open()
                        }

                        return (
                           <Button
                              ref={triggerRef}
                              type="button"
                              disabled={disabled}
                              variant="outline"
                              onClick={onClick}
                              className="flex gap-2"
                           >
                              <ImagePlus className="h-4" />
                              <p>
                                 {multiple
                                    ? runtimeT('messageLine338')
                                    : t('uploadImage')}
                              </p>
                           </Button>
                        )
                     }}
                  </CldUploadWidget>
               )}

               {uploadError ? (
                  <span role="alert" className="text-xs text-destructive">
                     {uploadError}
                  </span>
               ) : null}
               {uploading && uploadPercent !== null ? (
                  <UploadProgress percent={uploadPercent} />
               ) : null}
            </div>
         ) : null}
      </div>
   )
}

export default ImageUpload

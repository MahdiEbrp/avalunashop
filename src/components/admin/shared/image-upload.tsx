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
import { type Ref, useEffect, useRef, useState } from 'react'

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
   /* Blob first: it is the deployment's own storage, so an operator who has
      added it should not have to switch per upload. */
   const [uploadSource, setUploadSource] = useState<Source>(BLOB)
   const [uploadError, setUploadError] = useState<string | null>(null)
   /* Which destinations exist is a server fact: `BLOB_READ_WRITE_TOKEN` is a
      secret and Next strips it from this bundle, so reading `process.env` here
      answered "no Blob" for every deployment that had one. Asked once, on
      mount; `null` means "not answered yet" and renders nothing, exactly like
      the hydration guard below. */
   const [configured, setConfigured] = useState<{
      blob: boolean
      cloudinary: boolean
   } | null>(null)

   useEffect(() => {
      let active = true

      void (async () => {
         try {
            const response = await fetch(API_ADMIN_UPLOADS_SOURCES)
            if (!response.ok) return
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
            /* A failed probe is not an upload failure: the buttons simply stay
               as unconfigured as they were, and the first attempt reports the
               real problem. */
         }
      })()

      return () => {
         active = false
      }
   }, [])

   /* The browser only sends the provider-signed identity. The server verifies
      Cloudinary's signature and re-reads the resource before registering it. */
   const onCloudinaryUpload = (result: unknown): void => {
      void registerCloudinaryUpload(result)
   }

   const registerCloudinaryUpload = async (result: unknown) => {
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
         setUploadError(uploadErrorMessage(UPLOAD_FAILED_2))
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
         setUploadError(null)
         onChange(asset.url)
      } catch {
         setUploadError(uploadErrorMessage(UPLOAD_FAILED_2))
      }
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
   const activeSource: Source =
      restrictedSource ??
      (sources.includes(uploadSource) || sources.length === 0
         ? uploadSource
         : sources[0])

   /* The server has no storage to inspect, so the first paint is nothing at
      all and hydration decides; `useIsClient`'s contract is covered by
      `tests/unit/hooks/hooks.test.tsx`. Rendering a disabled button here would
      flash "unavailable" on every page that has an uploader. */
   /* v8 ignore next 3 */
   if (!isMounted) {
      return null
   }

   const onFilesPicked = async (
      files: FileList | null,
      input: HTMLInputElement
   ) => {
      const file = files?.[0]
      /* Cancelling the picker fires `change` with an empty list. */
      if (!file) return

      setUploadError(null)
      setUploading(true)

      try {
         const result = await uploadImageToBlob(file)
         if (result.ok) {
            if (isSafeMediaUrl(result.url)) onChange(result.url)
            else setUploadError(uploadErrorMessage(UPLOAD_FAILED_2))
         } else {
            setUploadError(uploadErrorMessage(result.message))
         }
      } finally {
         setUploading(false)
         /* Reset so picking the same file twice still fires `change`. */
         input.value = ''
      }
   }

   const renderSourcePicker = () => (
      /* Both destinations are real, so the operator chooses rather than the
         code guessing. A single configured source renders no picker at all. */
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
         <span>{t('uploadChooseSource')}</span>
         <Select
            value={activeSource}
            onValueChange={(value) => {
               setUploadSource(value as Source)
            }}
         >
            <SelectTrigger
               aria-label={t('uploadChooseSource')}
               className="w-auto min-h-10 border-transparent bg-muted/60 shadow-none focus:bg-muted focus:ring-0 focus:ring-offset-0 px-2.5 text-xs"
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

   return (
      <div>
         {showGallery ? (
            <div className="mb-4 flex flex-wrap items-center gap-4">
               {value.map((url) => (
                  <div
                     key={url}
                     className="relative w-50 h-50 rounded-md overflow-hidden"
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
         ) : null}

         {sources.length === 0 ? (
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
         ) : (
            <div className="flex flex-wrap items-center gap-3">
               {sources.length > 1 ? renderSourcePicker() : null}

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
            </div>
         )}
      </div>
   )
}

export default ImageUpload

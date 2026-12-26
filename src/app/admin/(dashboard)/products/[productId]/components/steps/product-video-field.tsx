'use client'

import { Button } from '@/components/admin/ui/button'
import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { ControlInput } from '@/components/ui/control-input'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   MAX_VIDEO_BYTES,
   VIDEO_CONTENT_TYPES,
   isSafeVideoUrl,
} from '@/lib/video-media'
import { upload } from '@vercel/blob/client'
import { ClapperboardIcon, UploadIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'

const VIDEO_URL = 'videoUrl' as const
const UPLOADING = 'uploading' as const
const VIDEO_MP4 = 'video/mp4' as const
const MP4_EXTENSION = 'mp4' as const
const WEBM_EXTENSION = 'webm' as const
const HYPHEN_SEPARATOR = '-' as const
const PUBLIC_ACCESS = 'public' as const
const API_ADMIN_UPLOADS_BLOB = '/api/admin/uploads/blob' as const
const UNSAFE_VIDEO_URL = 'UNSAFE_VIDEO_URL' as const
const VIDEO_ACCEPT = 'video/mp4,video/webm' as const

export function ProductVideoField({
   form,
   disabled,
}: Readonly<{ form: UseFormReturn<ProductFormValues>; disabled: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const [uploading, setUploading] = useState(false)
   const [fileName, setFileName] = useState<string | null>(null)
   const fileInputRef = useRef<HTMLInputElement>(null)
   return (
      <FormField
         control={form.control}
         name="videoUrl"
         render={({ field }) => {
            const hasVideo = Boolean(field.value && isSafeVideoUrl(field.value))
            return (
               <FormItem>
                  <FormLabel>{t('videoLabel')}</FormLabel>
                  <FormDescription>{t('videoHint')}</FormDescription>
                  {/* The native file box speaks the browser's language
                      («Choose File / No file chosen»), so it stays hidden
                      behind a Persian button — the same pattern the image
                      uploader uses. The input keeps its label for assistive
                      tech and tests; the button is what the eye sees. The
                      FormControl wraps the input (not the button) so the
                      field label still points at the real control. */}
                  <FormControl>
                     <ControlInput
                        ref={fileInputRef}
                        type="file"
                        accept={VIDEO_ACCEPT}
                        className="hidden"
                        disabled={disabled || uploading}
                        aria-label={t('videoUpload')}
                        onChange={(event) => {
                           const file = event.target.files?.[0]
                           event.target.value = ''
                           if (!file) return
                           if (
                              file.size > MAX_VIDEO_BYTES ||
                              !(
                                 VIDEO_CONTENT_TYPES as readonly string[]
                              ).includes(file.type) ||
                              !/\.(?:mp4|webm)$/i.test(file.name)
                           ) {
                              form.setError(VIDEO_URL, {
                                 message: t('videoFailed'),
                              })
                              return
                           }
                           setFileName(file.name)
                           void (async () => {
                              const previousUrl = field.value
                              field.onChange(UPLOADING)
                              setUploading(true)
                              form.clearErrors(VIDEO_URL)
                              try {
                                 const extension =
                                    file.type === VIDEO_MP4
                                       ? MP4_EXTENSION
                                       : WEBM_EXTENSION
                                 const id = crypto
                                    .randomUUID()
                                    .replaceAll(HYPHEN_SEPARATOR, '')
                                 const pathname =
                                    `avalunashop/videos/${id}.${extension}` as const
                                 const result = await upload(pathname, file, {
                                    access: PUBLIC_ACCESS,
                                    handleUploadUrl: API_ADMIN_UPLOADS_BLOB,
                                    contentType: file.type,
                                    multipart: true,
                                 })
                                 if (!isSafeVideoUrl(result.url))
                                    throw new Error(UNSAFE_VIDEO_URL)
                                 field.onChange(result.url)
                              } catch {
                                 field.onChange(previousUrl)
                                 setFileName(null)
                                 form.setError(VIDEO_URL, {
                                    message: t('videoFailed'),
                                 })
                              } finally {
                                 setUploading(false)
                              }
                           })()
                        }}
                     />
                  </FormControl>
                  <div className="flex flex-wrap items-center gap-2">
                     <Button
                        type="button"
                        variant="outline"
                        disabled={disabled || uploading}
                        loading={uploading}
                        loadingLabel={t('videoUploading')}
                        onClick={() => {
                           fileInputRef.current?.click()
                        }}
                     >
                        {hasVideo ? (
                           <ClapperboardIcon
                              className="me-1.5 size-4"
                              aria-hidden="true"
                           />
                        ) : (
                           <UploadIcon
                              className="me-1.5 size-4"
                              aria-hidden="true"
                           />
                        )}
                        {hasVideo ? t('videoChange') : t('videoUpload')}
                     </Button>
                     {fileName && !uploading ? (
                        <span
                           className="text-muted-foreground max-w-full truncate text-xs"
                           dir="ltr"
                        >
                           {fileName}
                        </span>
                     ) : null}
                  </div>
                  {uploading ? (
                     <p role="status" className="text-sm text-muted-foreground">
                        {t('videoUploading')}
                     </p>
                  ) : null}
                  {hasVideo ? (
                     <>
                        <video
                           className="w-full rounded-lg"
                           controls
                           preload="metadata"
                           src={field.value ?? undefined}
                           aria-label={t('productVideo')}
                        >
                           <track kind="captions" />
                        </video>
                        <Button
                           type="button"
                           variant="outline"
                           disabled={disabled || uploading}
                           onClick={() => {
                              field.onChange(null)
                              setFileName(null)
                              form.clearErrors(VIDEO_URL)
                           }}
                        >
                           {t('videoRemove')}
                        </Button>
                     </>
                  ) : null}
                  <FormMessage />
               </FormItem>
            )
         }}
      />
   )
}

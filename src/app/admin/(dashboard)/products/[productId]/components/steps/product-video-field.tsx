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
import { Input } from '@/components/admin/ui/input'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   MAX_VIDEO_BYTES,
   VIDEO_CONTENT_TYPES,
   isSafeVideoUrl,
} from '@/lib/video-media'
import { upload } from '@vercel/blob/client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'

const VIDEO_URL = 'videoUrl' as const
const UPLOADING = 'uploading' as const
const VIDEO_MP4 = 'video/mp4' as const
const MP4_FILE_TYPE_VIDEO_MP4 = 'mp4' as const
const WEBM = 'webm' as const
const HYPHEN_SEPARATOR = '-' as const
const PUBLIC = 'public' as const
const API_ADMIN_UPLOADS_BLOB = '/api/admin/uploads/blob' as const
const UNSAFE_VIDEO_URL_2 = 'UNSAFE_VIDEO_URL' as const

export function ProductVideoField({
   form,
   disabled,
}: Readonly<{ form: UseFormReturn<ProductFormValues>; disabled: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const [uploading, setUploading] = useState(false)
   return (
      <FormField
         control={form.control}
         name="videoUrl"
         render={({ field }) => (
            <FormItem>
               <FormLabel>{t('videoLabel')}</FormLabel>
               <FormDescription>{t('videoHint')}</FormDescription>
               <FormControl>
                  <Input
                     type="file"
                     accept="video/mp4,video/webm"
                     disabled={disabled || uploading}
                     aria-label={t('videoUpload')}
                     onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (!file) return
                        if (
                           file.size > MAX_VIDEO_BYTES ||
                           !(VIDEO_CONTENT_TYPES as readonly string[]).includes(
                              file.type
                           ) ||
                           !/\.(?:mp4|webm)$/i.test(file.name)
                        ) {
                           form.setError(VIDEO_URL, {
                              message: t('videoFailed'),
                           })
                           return
                        }
                        void (async () => {
                           const previousUrl = field.value
                           field.onChange(UPLOADING)
                           setUploading(true)
                           form.clearErrors(VIDEO_URL)
                           try {
                              const extension =
                                 file.type === VIDEO_MP4
                                    ? MP4_FILE_TYPE_VIDEO_MP4
                                    : WEBM
                              const id = crypto
                                 .randomUUID()
                                 .replaceAll(HYPHEN_SEPARATOR, '')
                              const formatAvalunashopVideosIdExtension = () => {
                                 const formatted =
                                    `avalunashop/videos/${id}.${extension}` as const
                                 return formatted
                              }
                              const result = await upload(
                                 formatAvalunashopVideosIdExtension(),
                                 file,
                                 {
                                    access: PUBLIC,
                                    handleUploadUrl: API_ADMIN_UPLOADS_BLOB,
                                    contentType: file.type,
                                    multipart: true,
                                 }
                              )
                              if (!isSafeVideoUrl(result.url))
                                 throw new Error(UNSAFE_VIDEO_URL_2)
                              field.onChange(result.url)
                           } catch {
                              field.onChange(previousUrl)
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
               {uploading ? (
                  <p role="status" className="text-sm text-muted-foreground">
                     {t('videoUploading')}
                  </p>
               ) : null}
               {field.value && isSafeVideoUrl(field.value) ? (
                  <>
                     <video
                        className="w-full rounded-lg"
                        controls
                        preload="metadata"
                        src={field.value}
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
                           form.clearErrors(VIDEO_URL)
                        }}
                     >
                        {t('videoRemove')}
                     </Button>
                  </>
               ) : null}
               <FormMessage />
            </FormItem>
         )}
      />
   )
}

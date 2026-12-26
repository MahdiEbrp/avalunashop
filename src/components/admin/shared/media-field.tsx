'use client'

import ImageUpload from '@/components/admin/shared/image-upload'
import { MediaPicker } from '@/components/admin/shared/media-picker'
import { Button } from '@/components/admin/ui/button'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ImageIcon, Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'

const STACKED = 'stacked' as const
const SQUARE = 'square' as const
const CONTAIN = 'contain' as const
const VIDEO = 'video' as const
const COVER = 'cover' as const
const INLINE = 'inline' as const
const PREVIEW_SIZES = '(min-width: 768px) 50vw, 100vw' as const

interface MediaFieldProps {
   disabled?: boolean
   onChange: (value: string) => void
   onRemove: (value: string) => void
   value: string[]
   /** Render the uploader's thumbnail row. False when the caller has its own gallery. */
   showGallery?: boolean
   showLibrary?: boolean
   /**
    * `inline` keeps the uploader's thumbnail row beside the buttons (the
    * historical layout). `stacked` renders one full-width aspect tile above
    * a non-wrapping button row and reserves the tile while empty, so
    * side-by-side fields (banner desktop/mobile) keep identical structure
    * and heights whether or not an image is picked — the inline gallery
    * used to shrink to a side thumbnail and stagger the buttons.
    */
   layout?: 'inline' | 'stacked'
   /** Stacked preview shape; square for logos, matching their real uses. */
   previewAspect?: 'video' | 'square'
   /** Logos must not crop: contain on a white plaque like the storefront. */
   previewFit?: 'cover' | 'contain'
   /** Caller shows its own guidance; drop the generic duplicated hint. */
   hideHint?: boolean
}

/** Shared upload-and-reuse field for admin image inputs. */
export function MediaField({
   disabled,
   onChange,
   onRemove,
   value,
   showGallery = true,
   showLibrary = true,
   layout = INLINE,
   previewAspect = VIDEO,
   previewFit = COVER,
   hideHint = false,
}: Readonly<MediaFieldProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)

   if (layout === STACKED) {
      const preview = value[0]
      return (
         <div className="grid min-w-0 gap-3">
            <div
               className={
                  previewAspect === SQUARE
                     ? 'relative mx-auto aspect-square w-full max-w-72 min-w-0 overflow-hidden rounded-xl bg-white ring-1 ring-border'
                     : 'relative aspect-video w-full min-w-0 overflow-hidden rounded-xl bg-muted'
               }
            >
               {preview ? (
                  <>
                     <Image
                        fill
                        sizes={PREVIEW_SIZES}
                        className={
                           previewFit === CONTAIN
                              ? 'object-contain p-4'
                              : 'object-cover'
                        }
                        alt={t('uploadedImageAlt')}
                        src={preview}
                     />
                     <div className="absolute end-2 top-2 z-10">
                        <Button
                           type="button"
                           disabled={disabled}
                           aria-label={t('delete')}
                           onClick={() => {
                              onRemove(preview)
                           }}
                           variant="destructive"
                           size="sm"
                        >
                           <Trash className="h-4" />
                        </Button>
                     </div>
                  </>
               ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                     <ImageIcon className="size-8" aria-hidden="true" />
                  </div>
               )}
            </div>
            <div className="flex min-h-11 min-w-0 flex-nowrap items-stretch gap-2 [&_button]:min-h-11 [&_button]:w-full">
               <div className="min-w-0 flex-1">
                  <ImageUpload
                     disabled={disabled}
                     onChange={onChange}
                     onRemove={onRemove}
                     value={value}
                     showGallery={false}
                  />
               </div>
               {showLibrary ? (
                  <div className="min-w-0 flex-1">
                     <MediaPicker disabled={disabled} onSelect={onChange} />
                  </div>
               ) : null}
            </div>
            {hideHint ? null : (
               <p className="text-xs text-muted-foreground">
                  {t('mediaFieldHint')}
               </p>
            )}
         </div>
      )
   }

   return (
      <div className="space-y-3">
         <div className="flex min-h-11 flex-wrap items-stretch gap-2 [&_button]:min-h-11">
            <ImageUpload
               disabled={disabled}
               onChange={onChange}
               onRemove={onRemove}
               value={value}
               showGallery={showGallery}
            />
            {showLibrary ? (
               <MediaPicker disabled={disabled} onSelect={onChange} />
            ) : null}
         </div>
         {hideHint ? null : (
            <p className="text-xs text-muted-foreground">
               {t('mediaFieldHint')}
            </p>
         )}
      </div>
   )
}

'use client'

import ImageUpload from '@/components/admin/shared/image-upload'
import { MediaPicker } from '@/components/admin/shared/media-picker'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'

interface MediaFieldProps {
   disabled?: boolean
   onChange: (value: string) => void
   onRemove: (value: string) => void
   value: string[]
   /** Render the uploader's thumbnail row. False when the caller has its own gallery. */
   showGallery?: boolean
   showLibrary?: boolean
}

/** Shared upload-and-reuse field for admin image inputs. */
export function MediaField({
   disabled,
   onChange,
   onRemove,
   value,
   showGallery = true,
   showLibrary = true,
}: Readonly<MediaFieldProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.common)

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
         <p className="text-xs text-muted-foreground">{t('mediaFieldHint')}</p>
      </div>
   )
}

'use client'

import {
   Dialog,
   DialogContent,
   DialogHeader,
   DialogTitle,
} from '@/components/admin/ui/dialog'
import { ButtonBase } from '@/components/ui/button-base'
import { type ContentIconName, parseIconValue } from '@/lib/icon-value'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import dynamic from 'next/dynamic'
import { useState } from 'react'

import { ContentIcon } from './content-icon'

const ICON_BROWSER_NAMESPACE = 'iconBrowser'
const CONTENT_ICON_NAMESPACE = 'contentIcon'
const LEGACY_KIND = 'legacy'
const LUCIDE_KIND = 'lucide'
const CUSTOM_KIND = 'custom'
const NONE_VALUE = 'none'
const LTR = 'ltr'
const TAB_CUSTOM = 'tabCustom'
const LABEL_KEY = 'label'

/* The browser (lucide catalogue + upload) loads only when opened. */
const IconBrowser = dynamic(
   () => import('./icon-browser').then((module) => module.IconBrowser),
   { ssr: false }
)

/**
 * Icon field used wherever content needs an icon — menus, shortcuts,
 * socials, category icons. Opens the icon browser: search across every
 * lucide icon, previously uploaded custom SVGs, and safe SVG upload.
 */
export function IconPicker({
   value,
   onChange,
   label,
}: Readonly<{
   value: ContentIconName
   onChange: (value: ContentIconName) => void
   label?: string
}>) {
   const t = useTranslations(ICON_BROWSER_NAMESPACE)
   const tLegacy = useTranslations(CONTENT_ICON_NAMESPACE)
   const [open, setOpen] = useState(false)
   const accessibleLabel = label ?? tLegacy(LABEL_KEY)
   const parsed = parseIconValue(value)
   let displayName = t(NONE_VALUE)
   switch (parsed.kind) {
      case LEGACY_KIND: {
         displayName = tLegacy(parsed.name)
         break
      }
      case LUCIDE_KIND: {
         displayName = parsed.name
         break
      }
      case CUSTOM_KIND: {
         displayName = t(TAB_CUSTOM)
         break
      }
      default: {
         break
      }
   }

   return (
      <>
         <ButtonBase
            type="button"
            aria-label={accessibleLabel}
            title={accessibleLabel}
            onClick={() => {
               setOpen(true)
            }}
            className={cn(
               'inline-flex min-h-11 items-center gap-2 rounded-2xl bg-muted/60 px-3 text-sm transition-colors',
               'hover:bg-accent hover:text-accent-foreground'
            )}
         >
            <ContentIcon name={value} />
            <span dir={parsed.kind === LUCIDE_KIND ? LTR : undefined}>
               {displayName}
            </span>
         </ButtonBase>
         <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="max-w-2xl">
               <DialogHeader>
                  <DialogTitle>{t('title')}</DialogTitle>
               </DialogHeader>
               {open && (
                  <IconBrowser
                     value={value}
                     onSelect={(next) => {
                        onChange(next)
                        setOpen(false)
                     }}
                  />
               )}
            </DialogContent>
         </Dialog>
      </>
   )
}

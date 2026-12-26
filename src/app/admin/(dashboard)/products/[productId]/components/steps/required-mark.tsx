'use client'

import { FormLabel } from '@/components/admin/ui/form'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import type * as React from 'react'

/**
 * A required field's label with its « *» mark.
 *
 * The mark sits *beside* the label element, not inside it: inside, it glues
 * itself to the label's text («برند *»), which screen readers read aloud and
 * label lookups no longer match. The requirement itself is announced by the
 * control's `aria-required`; the mark is for the eye scanning the form
 * before pressing «بعدی».
 */
export function RequiredLabel({
   children,
}: Readonly<{ children: React.ReactNode }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   return (
      <span className="flex items-center">
         <FormLabel>{children}</FormLabel>
         <span aria-hidden="true" className="text-destructive">
            {t('requiredMark')}
         </span>
      </span>
   )
}

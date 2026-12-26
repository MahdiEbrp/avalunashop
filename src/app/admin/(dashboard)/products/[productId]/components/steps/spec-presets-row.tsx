'use client'

import { Button } from '@/components/admin/ui/button'
import { SpecIcon } from '@/components/product/spec-icon'
import type { AdminAttributeDefinition } from '@/lib/product-wizard'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import {
   type SpecPreset,
   missingSpecPresets,
   specPresetCreateBody,
} from '@/lib/spec-presets'
import { Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const API_ATTRIBUTES = '/api/admin/attributes' as const
const API_GROUPS = '/api/admin/attribute-groups' as const
const HTTP_POST = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_CONFLICT = 409

interface AttributeGroupRow {
   id: string
   name: string
}

/**
 * Resolve the preset's «مشخصات فنی» section, creating it when missing.
 * A 409 means another save created it first — re-read and use that row.
 */
async function resolveGroupId(preset: SpecPreset): Promise<string | null> {
   const listResponse = await fetch(API_GROUPS, {
      cache: FETCH_CACHE_NO_STORE,
   })
   if (listResponse.ok) {
      const groups = (await listResponse.json()) as AttributeGroupRow[]
      const existing = groups.find((group) => group.name === preset.group)
      if (existing) return existing.id
   }

   const createResponse = await fetch(API_GROUPS, {
      method: HTTP_POST,
      headers: { 'Content-Type': JSON_CONTENT_TYPE },
      body: JSON.stringify({
         name: preset.group,
         sortOrder: preset.groupSortOrder,
      }),
      cache: FETCH_CACHE_NO_STORE,
   })
   if (createResponse.ok) {
      const group = (await createResponse.json()) as AttributeGroupRow
      return group.id
   }
   if (createResponse.status === HTTP_CONFLICT) {
      const retry = await fetch(API_GROUPS, { cache: FETCH_CACHE_NO_STORE })
      if (retry.ok) {
         const groups = (await retry.json()) as AttributeGroupRow[]
         return groups.find((group) => group.name === preset.group)?.id ?? null
      }
   }
   /* Ungrouped is a valid fallback («سایر مشخصات»); failing the whole
      preset because its section could not be created would be worse. */
   return null
}

/**
 * One-tap structured spec presets for the specs step, mirroring the variant
 * axes presets («محور سایز» / «محور رنگ»): each chip creates the definition
 * with its ready-made options through the ordinary admin attribute API, then
 * the step reloads and the field is there to fill with one tap per value.
 *
 * Presets already present (seeded by `prisma/sql`, or created by hand under
 * the same name) are not offered again. When every preset exists the row
 * disappears entirely — the fields below are the interface then.
 */
export function SpecPresetsRow({
   definitions,
   disabled,
   onCreated,
}: Readonly<{
   definitions: AdminAttributeDefinition[]
   disabled: boolean
   onCreated: () => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const [creatingKey, setCreatingKey] = useState<string | null>(null)
   const missing = missingSpecPresets(definitions)

   if (missing.length === 0) return null

   const create = async (preset: SpecPreset) => {
      if (creatingKey) return
      setCreatingKey(preset.key)
      try {
         const groupId = await resolveGroupId(preset)
         const response = await fetch(API_ATTRIBUTES, {
            method: HTTP_POST,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(specPresetCreateBody(preset, groupId)),
            cache: FETCH_CACHE_NO_STORE,
         })
         /* 409: the key was seeded/created between fetch and click. The
            definition exists either way, so reloading is success. */
         if (!response.ok && response.status !== HTTP_CONFLICT) {
            toast.error(t('specPresetFailedToast'))
            return
         }
         toast.success(t('specPresetCreatedToast', { name: preset.name }))
         onCreated()
      } catch {
         toast.error(t('specPresetFailedToast'))
      } finally {
         setCreatingKey(null)
      }
   }

   return (
      <div className="space-y-2 rounded-lg bg-muted/60 p-3">
         <div>
            <h4 className="text-sm font-bold">{t('specPresetsTitle')}</h4>
            <p className="text-xs text-muted-foreground">
               {t('specPresetsHint')}
            </p>
         </div>
         <div className="flex flex-wrap items-center gap-2">
            {missing.map((preset) => (
               <Button
                  key={preset.key}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-11"
                  disabled={disabled || creatingKey !== null}
                  aria-label={t('specPresetAddAria', { name: preset.name })}
                  aria-busy={creatingKey === preset.key}
                  onClick={() => {
                     void create(preset)
                  }}
               >
                  <SpecIcon specKey={preset.key} />
                  {preset.name}
                  <Plus className="h-4 w-4" aria-hidden="true" />
               </Button>
            ))}
         </div>
      </div>
   )
}

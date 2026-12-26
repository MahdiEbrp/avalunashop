'use client'

import { JalaliDateField } from '@/components/admin/shared/jalali-date-field'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   cycleBoolean,
   formatNumberInput,
   parseNumberInput,
} from '@/lib/attribute-inputs'
import type {
   AdminAttributeDefinition,
   AttributeDraft,
} from '@/lib/product-wizard'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'

import { OptionChips } from './option-chips'

const CONTRACT_TEXT = 'TEXT' as const
const CONTRACT_NUMBER = 'NUMBER' as const
const CONTRACT_BOOLEAN = 'BOOLEAN' as const
const DEFAULT_VARIANT = 'default' as const
const CONTRACT_OUTLINE = 'outline' as const
const DATE_DATE_FORMAT = 'DATE' as const
const CODE_SINGLE_SELECT = 'SINGLE_SELECT' as const
const CONTRACT_COLOR = 'COLOR' as const
const CODE_MULTI_SELECT = 'MULTI_SELECT' as const

/** Empty string from a cleared number input means «no value», not zero. */
export function numberOrUndefined(raw: string): number | undefined {
   return parseNumberInput(raw)
}

/**
 * The control for one attribute value.
 *
 * Kept separate from the step that renders the list because the control grew
 * a branch per type — text, number with a unit, tri-state boolean, single and
 * multi select, colour, date — and the step's own job is ordering, required
 * badges and the fetch, not six switches.
 */

export interface AttributeValueInputProps {
   definition: AdminAttributeDefinition
   draft: AttributeDraft | undefined
   disabled: boolean
   onPatch: (patch: Partial<AttributeDraft>) => void
}

/** 「value of this field」 — the accessible name every control hangs on. */
const fieldName = (definition: AdminAttributeDefinition) => definition.name

/** One definition's value editor — the control follows the data type. */
export function AttributeValueInput({
   definition,
   draft,
   disabled,
   onPatch,
}: Readonly<AttributeValueInputProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)

   switch (definition.type) {
      case CONTRACT_TEXT: {
         return (
            <Input
               aria-label={fieldName(definition)}
               disabled={disabled}
               value={draft?.text ?? ''}
               onChange={(event) => {
                  onPatch({ text: event.target.value })
               }}
            />
         )
      }
      case CONTRACT_NUMBER: {
         return (
            <NumberField
               definition={definition}
               value={draft?.number}
               disabled={disabled}
               onPatch={onPatch}
            />
         )
      }
      case CONTRACT_BOOLEAN: {
         return (
            <span className="flex items-center gap-1">
               {[true, false].map((answer) => (
                  <Button
                     key={String(answer)}
                     type="button"
                     size="sm"
                     variant={
                        draft?.boolean === answer
                           ? DEFAULT_VARIANT
                           : CONTRACT_OUTLINE
                     }
                     aria-pressed={draft?.boolean === answer}
                     disabled={disabled}
                     onClick={() => {
                        /* Pressing the selected answer clears it: without this
                           «بدون پاسخ» was a state you could enter and never
                           leave. */
                        const next = cycleBoolean(draft?.boolean, answer)

                        onPatch({ boolean: next })
                     }}
                  >
                     {answer ? t('yesLabel') : t('noLabel')}
                  </Button>
               ))}
            </span>
         )
      }
      case DATE_DATE_FORMAT: {
         return (
            <JalaliDateField
               value={draft?.date}
               disabled={disabled}
               label={fieldName(definition)}
               onChange={(iso) => {
                  onPatch({ date: iso })
               }}
            />
         )
      }
      case CODE_SINGLE_SELECT:
      case CONTRACT_COLOR:
      case CODE_MULTI_SELECT: {
         return (
            <OptionChips
               definition={definition}
               selected={draft?.optionIds ?? []}
               disabled={disabled}
               onSelect={(next) => {
                  onPatch({ optionIds: next })
               }}
            />
         )
      }
   }
}

interface NumberFieldProps {
   definition: AdminAttributeDefinition
   value: number | undefined
   disabled: boolean
   onPatch: (patch: Partial<AttributeDraft>) => void
}

/**
 * A number field that accepts a Persian keyboard.
 *
 * Not `type="number"`: the browser discards every character it does not
 * recognise, so «۱۲» typed on a Persian layout left the box empty with the
 * cursor mid-field and no error — the admin retyped, it failed again, and the
 * only workaround was switching layouts. As a text box with
 * `inputMode="decimal"` the phone still shows a number pad, the value can hold
 * «۱٬۲۰۰», and the parsing happens in `parseNumberInput`.
 */
function NumberField({
   definition,
   value,
   disabled,
   onPatch,
}: Readonly<NumberFieldProps>) {
   const unitId = useId()
   /* The box holds what was typed, not the parsed number: reformatting on every
      keystroke would move the cursor to the end mid-edit. It also means a
      trailing separator («۱۲.») survives long enough to type a decimal. */
   const [text, setText] = useState<string | undefined>()
   const shown = text ?? formatNumberInput(value)

   return (
      <span className="flex items-center gap-2">
         <Input
            inputMode="decimal"
            dir="ltr"
            aria-label={definition.name}
            aria-describedby={definition.unit ? unitId : undefined}
            disabled={disabled}
            className="w-32 text-start tabular-nums"
            value={shown}
            onChange={(event) => {
               setText(event.target.value)
               onPatch({ number: parseNumberInput(event.target.value) })
            }}
            onBlur={() => {
               /* On the way out, snap to the canonical form so «۱۲٬۰۰۰» and
                  «12000» look the same once left. */
               setText(undefined)
            }}
         />
         {definition.unit ? (
            <span id={unitId} className="text-xs text-muted-foreground">
               {definition.unit}
            </span>
         ) : null}
      </span>
   )
}

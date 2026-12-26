'use client'

import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ButtonBase } from '@/components/ui/button-base'
import {
   formatJalaliDate,
   fromJalaliParts,
   jalaliYearsAround,
   toJalaliParts,
} from '@/lib/attribute-inputs'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

const LIMIT_6 = 6
const LIMIT_31 = 31
const LIMIT_12 = 12
const LIMIT_30 = 30
const LIMIT_29 = 29

/** Month names, in order, as the picker lists them. */
const MONTH_KEYS = [
   'far',
   'ord',
   'kho',
   'tir',
   'mor',
   'sha',
   'meh',
   'aba',
   'aza',
   'dey',
   'bah',
   'esf',
] as const

interface JalaliDateFieldProps {
   /** The stored `yyyy-mm-dd`, Gregorian. */
   value: string | undefined
   disabled: boolean
   /**
    * Receives the Gregorian ISO day, which is what the API holds. Called with
    * no argument to clear — the field has no separate clear callback.
    */
   onChange: (iso?: string) => void
   label: string
}

interface PartialDate {
   jy?: number
   jm?: number
   jd?: number
}

/**
 * A date stored as ISO and shown as a Hijri-Shamsi date.
 *
 * `<input type="date">` shows the Gregorian calendar, which on a Persian admin
 * panel means the operator reads 1405-09-13 off the product page and then has
 * to compute December in their head to find it again. This keeps the
 * conversion in one place (`@/lib/attribute-inputs`) and shows the long form
 * above three selects.
 *
 * Three selects rather than a calendar popover: keyboard-navigable and
 * screen-reader-labelled, and a year grid is not worth a dependency for one
 * field. An unpicked part is the placeholder — Radix forbids the empty-string
 * item the native disabled option used to be.
 */
export function JalaliDateField({
   value,
   disabled,
   onChange,
   label,
}: Readonly<JalaliDateFieldProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)

   /**
    * The three boxes hold a partial date while it is being assembled.
    *
    * Without this, choosing a year on an empty field went nowhere: the field
    * was controlled by the *committed* ISO value, which cannot exist until all
    * three parts are set — so the year select snapped back to empty on the
    * next render and the date was impossible to enter.
    */
   const [pending, setPending] = useState<PartialDate>({})

   const stored = value === undefined ? undefined : toJalaliParts(value)
   const shown: PartialDate = { ...stored, ...pending }
   const years = jalaliYearsAround(value, LIMIT_6)

   const pick = (patch: PartialDate) => {
      const next = { ...shown, ...patch }

      setPending(next)

      /* All three are required before a day exists; until then the boxes just
         keep what was picked. */
      if (next.jy === undefined) return
      if (next.jm === undefined) return
      if (next.jd === undefined) return

      const iso = fromJalaliParts(next.jy, next.jm, next.jd)

      /* A day that month does not have (31 Mehr) never commits; the boxes stay
         where the admin put them rather than snapping to a different date than
         the one they meant. */
      if (iso !== undefined) {
         onChange(iso)
         /* The committed value now drives the boxes; keeping `pending` would
            shadow it and let the two drift apart. */
         setPending({})
      }
   }

   /* First six months have 31 days, the next five 30, Esfand 29 or 30. Asking
      `fromJalaliParts` for day 30 of Esfand is the exact test and costs one
      lookup, not 31. */
   const maxDay = (() => {
      if (shown.jy === undefined || shown.jm === undefined) return LIMIT_31
      if (shown.jm <= LIMIT_6) return LIMIT_31
      if (![LIMIT_12].includes(shown.jm)) return LIMIT_30

      return fromJalaliParts(shown.jy, LIMIT_12, LIMIT_30) === undefined
         ? LIMIT_29
         : LIMIT_30
   })()

   /* A day that no longer exists after switching month is dropped rather than
      left selected-but-invalid. */
   const day =
      shown.jd !== undefined && shown.jd > maxDay ? undefined : shown.jd

   const selectClass =
      'w-auto min-h-10 border-transparent bg-muted/60 shadow-none focus:bg-muted focus:ring-0 focus:ring-offset-0 px-2.5 text-xs tabular-nums'

   const formatFormatJalaliDateValueValue = () => {
      const formatted = `${formatJalaliDate(value)} · ${value}` as const
      return formatted
   }
   return (
      <div className="flex flex-col gap-1.5">
         <span className="text-xs text-muted-foreground">
            {/* What the API will actually receive, so there is no surprise
                after saving. */}
            {value === undefined
               ? t('dateEmpty')
               : formatFormatJalaliDateValueValue()}
         </span>

         <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={label}
         >
            <Select
               disabled={disabled}
               value={shown.jy === undefined ? undefined : String(shown.jy)}
               onValueChange={(value) => {
                  pick({ jy: Number(value) })
               }}
            >
               <SelectTrigger
                  aria-label={t('dateYear')}
                  className={`${selectClass} min-w-24`}
               >
                  <SelectValue placeholder={t('dateYear')} />
               </SelectTrigger>
               <SelectContent>
                  {years.map((year) => (
                     <SelectItem key={year} value={String(year)}>
                        {new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                           year
                        )}
                     </SelectItem>
                  ))}
               </SelectContent>
            </Select>

            <Select
               disabled={disabled}
               value={shown.jm === undefined ? undefined : String(shown.jm)}
               onValueChange={(value) => {
                  pick({ jm: Number(value) })
               }}
            >
               <SelectTrigger
                  aria-label={t('dateMonth')}
                  className={`${selectClass} min-w-28`}
               >
                  <SelectValue placeholder={t('dateMonth')} />
               </SelectTrigger>
               <SelectContent>
                  {MONTH_KEYS.map((key, index) => {
                     const formatDateMonthKey = () => {
                        const formatted = `dateMonth_${key}` as const
                        return formatted
                     }
                     return (
                        <SelectItem key={key} value={String(index + 1)}>
                           {t(formatDateMonthKey())}
                        </SelectItem>
                     )
                  })}
               </SelectContent>
            </Select>

            <Select
               disabled={disabled}
               value={day === undefined ? undefined : String(day)}
               onValueChange={(value) => {
                  pick({ jd: Number(value) })
               }}
            >
               <SelectTrigger
                  aria-label={t('dateDay')}
                  className={`${selectClass} w-20`}
               >
                  <SelectValue placeholder={t('dateDay')} />
               </SelectTrigger>
               <SelectContent>
                  {Array.from({ length: maxDay }, (_, index) => index + 1).map(
                     (value) => (
                        <SelectItem key={value} value={String(value)}>
                           {new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
                              value
                           )}
                        </SelectItem>
                     )
                  )}
               </SelectContent>
            </Select>

            {value === undefined ? null : (
               <ButtonBase
                  type="button"
                  disabled={disabled}
                  className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition hover:text-foreground"
                  onClick={() => {
                     setPending({})
                     onChange()
                  }}
               >
                  {t('dateClear')}
               </ButtonBase>
            )}
         </div>
      </div>
   )
}

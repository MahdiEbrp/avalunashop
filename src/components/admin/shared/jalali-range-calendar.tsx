'use client'

import { Button } from '@/components/admin/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import { parseIsoDate, toFaDigits } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { format } from 'date-fns'
import {
   addMonths,
   eachDayOfInterval,
   endOfMonth,
   format as formatJalali,
   getDay,
   isSameDay,
   isSameMonth,
   isToday,
   startOfMonth,
   subMonths,
} from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useState } from 'react'

const YYYY_MM_DD = 'yyyy-MM-dd' as const
const D_MMMM_YYYY = 'd MMMM yyyy' as const
const CONST_LEADING_BLANKS_GET__7 = 7
const MMMM_YYYY = 'MMMM yyyy' as const
const STRING_TO_FA_DIGITS_FORMAT_JALALI = 'd' as const
const EMPTY_VALUE_MARKER = '—' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_dashboard_jalali_range_calendar' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const WEEKDAYS = [
   runtimeT('messageLine26'),
   runtimeT('messageLine26_2'),
   runtimeT('messageLine26_3'),
   runtimeT('messageLine26_4'),
   runtimeT('messageLine26_5'),
   runtimeT('messageLine26_6'),
   runtimeT('messageLine26_7'),
] as const

const gregorianIso = (date: Date) => format(date, YYYY_MM_DD)

const jalaliDayLabel = (date: Date) =>
   toFaDigits(formatJalali(date, D_MMMM_YYYY, { locale: faIR }))

interface JalaliRangeCalendarProps {
   /** Gregorian ISO bounds (`yyyy-MM-dd`) for prefill, if any. */
   fromIso?: string
   toIso?: string
   /**
    * Emits Gregorian ISO bounds; the URL contract stays calendar-agnostic.
    * A bound is `null` only with `allowPartial` (open-ended ranges).
    */
   onApply: (fromIso: string | null, toIso: string | null) => void
   /** Allow applying with a single bound (banner scheduling: empty = unlimited). */
   allowPartial?: boolean
   /** Gregorian ISO day bounds; days outside are not selectable. */
   minIso?: string
   maxIso?: string
   /**
    * Allow picking days after today (default false — the orders filter is a
    * look-back range). Discount campaigns schedule validity into the future,
    * so they opt in.
    */
   allowFutureDays?: boolean
}

/**
 * Compact Jalali (Persian) calendar for picking a custom range. Weeks start
 * on Saturday; days after today are not selectable.
 */
export const JalaliRangeCalendar = ({
   fromIso,
   toIso,
   onApply,
   allowFutureDays = false,
   allowPartial = false,
   minIso,
   maxIso,
}: Readonly<JalaliRangeCalendarProps>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_range)
   const initialFrom = parseIsoDate(fromIso)
   const initialTo = parseIsoDate(toIso)
   const [viewMonth, setViewMonth] = useState<Date>(() =>
      startOfMonth(initialFrom ?? new Date())
   )
   const [from, setFrom] = useState<Date | null>(initialFrom)
   const [to, setTo] = useState<Date | null>(initialTo)

   const monthStart = startOfMonth(viewMonth)
   const monthEnd = endOfMonth(viewMonth)
   const days = eachDayOfInterval({ start: monthStart, end: monthEnd })
   const leadingBlanks = (getDay(monthStart) + 1) % CONST_LEADING_BLANKS_GET__7
   const minDay = parseIsoDate(minIso)
   const maxDay = parseIsoDate(maxIso)
   const atCurrentMonth =
      !allowFutureDays && isSameMonth(monthStart, new Date())
   const atMaxMonth = Boolean(maxDay && isSameMonth(monthStart, maxDay))
   const atMinMonth = Boolean(minDay && isSameMonth(monthStart, minDay))
   const canApply = allowPartial ? Boolean(from || to) : Boolean(from && to)

   const pickDay = (day: Date) => {
      if (!from || (from && to) || (from && !to && day < from)) {
         setFrom(day)
         setTo(null)
         return
      }
      setTo(day)
   }

   const inRange = (day: Date) => Boolean(from && to && day > from && day < to)

   return (
      <div className="w-64 max-w-full select-none" dir="rtl">
         <div className="mb-2 flex items-center justify-between">
            <Button
               type="button"
               variant="ghost"
               size="icon-sm"
               aria-label={t('previousMonth')}
               disabled={atMinMonth}
               onClick={() => {
                  setViewMonth((month) => subMonths(month, 1))
               }}
               className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            >
               <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
            <p className="text-sm font-semibold tabular-nums">
               {toFaDigits(
                  formatJalali(monthStart, MMMM_YYYY, { locale: faIR })
               )}
            </p>
            <Button
               type="button"
               variant="ghost"
               size="icon-sm"
               aria-label={t('nextMonth')}
               disabled={atCurrentMonth || atMaxMonth}
               onClick={() => {
                  setViewMonth((month) => addMonths(month, 1))
               }}
               className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
               <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
         </div>
         <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((day) => (
               <span key={day} className="py-1">
                  {day}
               </span>
            ))}
         </div>
         <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingBlanks }, (_, index) => {
               const formatBlankLine138 = () => {
                  const formatted = `blank-${String(index)}` as const
                  return formatted
               }
               return <span key={formatBlankLine138()} />
            })}
            {days.map((day) => {
               const selected =
                  (from && isSameDay(day, from)) || (to && isSameDay(day, to))
               const isFuture =
                  (!allowFutureDays && day > new Date()) ||
                  Boolean(minDay && day < minDay) ||
                  Boolean(maxDay && day > maxDay)
               return (
                  <ButtonBase
                     key={day.toISOString()}
                     type="button"
                     disabled={isFuture}
                     onClick={() => {
                        pickDay(day)
                     }}
                     aria-pressed={Boolean(selected)}
                     className={cn(
                        'h-8 w-8 rounded-full text-xs tabular-nums transition-all duration-150',
                        selected &&
                           'bg-foreground font-semibold text-background',
                        !selected && inRange(day) && 'bg-muted text-foreground',
                        !selected &&
                           !inRange(day) &&
                           'text-foreground hover:bg-muted',
                        isToday(day) &&
                           !selected &&
                           'ring-1 ring-foreground/40',
                        isFuture && 'cursor-not-allowed opacity-30'
                     )}
                  >
                     {toFaDigits(
                        formatJalali(day, STRING_TO_FA_DIGITS_FORMAT_JALALI)
                     )}
                  </ButtonBase>
               )
            })}
         </div>
         <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs">
            <span className="text-muted-foreground">
               {t('from')}
               {runtimeT('textLine160')}
               {from ? jalaliDayLabel(from) : EMPTY_VALUE_MARKER}
               {allowPartial && from ? (
                  <ButtonBase
                     type="button"
                     aria-label={t('clearFrom')}
                     className="ms-1 cursor-pointer text-destructive"
                     onClick={() => {
                        setFrom(null)
                     }}
                  >
                     ×
                  </ButtonBase>
               ) : null}
               <br />
               {t('to')}
               {runtimeT('textLine160')}
               {to ? jalaliDayLabel(to) : EMPTY_VALUE_MARKER}
               {allowPartial && to ? (
                  <ButtonBase
                     type="button"
                     aria-label={t('clearTo')}
                     className="ms-1 cursor-pointer text-destructive"
                     onClick={() => {
                        setTo(null)
                     }}
                  >
                     ×
                  </ButtonBase>
               ) : null}
            </span>
            <Button
               type="button"
               size="sm"
               disabled={!canApply}
               onClick={() => {
                  onApply(
                     from ? gregorianIso(from) : null,
                     to ? gregorianIso(to) : null
                  )
               }}
            >
               {t('apply')}
            </Button>
         </div>
      </div>
   )
}

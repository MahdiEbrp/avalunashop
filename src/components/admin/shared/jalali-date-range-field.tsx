'use client'

import { JalaliRangeCalendar } from '@/components/admin/shared/jalali-range-calendar'
import { Button } from '@/components/admin/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import {
   Popover,
   PopoverContent,
   PopoverTrigger,
} from '@/components/ui/popover'
import { parseIsoDate, toFaDigits } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { format as formatJalali } from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import { CalendarDays, Check, ChevronDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

/** Gregorian ISO day bounds (`yyyy-MM-dd`); `null` = open-ended. */
export interface JalaliDateRangeValue {
   from: string | null
   to: string | null
}

export interface JalaliDateRangePreset {
   key: string
   label: string
   selected?: boolean
   onSelect: () => void
}

const dayLabel = (iso: string | null): string | null => {
   const date = parseIsoDate(iso ?? undefined)
   return date
      ? toFaDigits(formatJalali(date, 'd MMMM yyyy', { locale: faIR }))
      : null
}

/** «۵ دی ۱۴۰۵ – ۱۰ دی ۱۴۰۵», or «از …» / «تا …» for an open-ended range. */
export function jalaliRangeLabel(
   value: JalaliDateRangeValue,
   fromWord: string,
   toWord: string
): string | null {
   const from = dayLabel(value.from)
   const to = dayLabel(value.to)
   if (from && to) return `${from} – ${to}`
   if (from) return `${fromWord} ${from}`
   if (to) return `${toWord} ${to}`
   return null
}

interface JalaliDateRangeFieldProps {
   value: JalaliDateRangeValue
   onChange: (value: JalaliDateRangeValue) => void
   /** Accessible name of the trigger. */
   label: string
   placeholder?: string
   disabled?: boolean
   /** Show «پاک‌کردن بازه» in the popover when a bound is set. */
   clearable?: boolean
   /** Allow a single bound (empty side = unlimited). */
   allowPartial?: boolean
   allowFutureDays?: boolean
   minIso?: string
   maxIso?: string
   /**
    * Preset rows. With `expandableCustom` they render as a menu and the
    * calendar opens from the «بازه دلخواه» row (dashboard behaviour);
    * otherwise they render as chips above the always-visible calendar.
    */
   presets?: JalaliDateRangePreset[]
   expandableCustom?: boolean
   customSelected?: boolean
   /** Overrides the formatted range on the trigger (dashboard preset name). */
   triggerLabel?: string
   triggerVariant?: 'outline' | 'ghost' | 'secondary'
   triggerSize?: 'sm' | 'default' | 'lg'
   triggerClassName?: string
   /** Hide the trigger text below 420px (dashboard header). */
   compactTrigger?: boolean
   align?: 'start' | 'center' | 'end'
}

function PresetMenu({
   presets,
   customSelected,
   customLabel,
   onPreset,
   onToggleCustom,
}: Readonly<{
   presets: JalaliDateRangePreset[]
   customSelected: boolean
   customLabel: string
   onPreset: (preset: JalaliDateRangePreset) => void
   onToggleCustom: () => void
}>) {
   return (
      <div role="menu" className="flex w-48 max-w-full flex-col">
         {presets.map((preset) => (
            <ButtonBase
               key={preset.key}
               type="button"
               role="menuitemradio"
               aria-checked={Boolean(preset.selected)}
               onClick={() => {
                  onPreset(preset)
               }}
               className={cn(
                  'flex h-10 cursor-pointer items-center justify-between rounded-md px-3 text-sm transition-colors duration-150',
                  preset.selected
                     ? 'bg-muted font-semibold text-foreground'
                     : 'text-foreground hover:bg-muted'
               )}
            >
               {preset.label}
               {preset.selected ? (
                  <Check className="h-4 w-4" aria-hidden />
               ) : null}
            </ButtonBase>
         ))}
         <ButtonBase
            type="button"
            role="menuitemradio"
            aria-checked={customSelected}
            onClick={onToggleCustom}
            className={cn(
               'flex h-10 cursor-pointer items-center justify-between rounded-md px-3 text-sm transition-colors duration-150',
               customSelected
                  ? 'bg-muted font-semibold text-foreground'
                  : 'text-foreground hover:bg-muted'
            )}
         >
            {customLabel}
            {customSelected ? <Check className="h-4 w-4" aria-hidden /> : null}
         </ButtonBase>
      </div>
   )
}

function PresetChips({
   presets,
   onPreset,
}: Readonly<{
   presets: JalaliDateRangePreset[]
   onPreset: (preset: JalaliDateRangePreset) => void
}>) {
   return (
      <div className="mb-2 flex flex-wrap gap-1.5">
         {presets.map((preset) => (
            <ButtonBase
               key={preset.key}
               type="button"
               aria-pressed={Boolean(preset.selected)}
               onClick={() => {
                  onPreset(preset)
               }}
               className={cn(
                  'min-h-9 cursor-pointer rounded-full px-3 text-xs transition-colors duration-150',
                  preset.selected
                     ? 'bg-accent font-semibold text-accent-foreground'
                     : 'bg-muted text-foreground hover:bg-accent'
               )}
            >
               {preset.label}
            </ButtonBase>
         ))}
      </div>
   )
}

/**
 * Shared Jalali date-range picker: borderless token-background trigger,
 * popover with optional presets and the range calendar. Dashboard,
 * banner scheduling, discount codes and order/payment filters all use
 * this instead of hand-rolling popover + calendar each time.
 */
export function JalaliDateRangeField({
   value,
   onChange,
   label,
   placeholder,
   disabled = false,
   clearable = false,
   allowPartial = false,
   allowFutureDays = false,
   minIso,
   maxIso,
   presets,
   expandableCustom = false,
   customSelected = false,
   triggerLabel,
   triggerVariant = 'ghost',
   triggerSize = 'default',
   triggerClassName,
   compactTrigger = false,
   align = 'start',
}: Readonly<JalaliDateRangeFieldProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_range)
   const [open, setOpen] = useState(false)
   const [customOpen, setCustomOpen] = useState(customSelected)

   const rangeLabel = jalaliRangeLabel(value, t('from'), t('to'))
   const shownLabel = triggerLabel ?? rangeLabel ?? placeholder ?? t('custom')
   const hasValue = Boolean(value.from || value.to)

   const calendar = (
      <JalaliRangeCalendar
         fromIso={value.from ?? undefined}
         toIso={value.to ?? undefined}
         allowFutureDays={allowFutureDays}
         allowPartial={allowPartial}
         minIso={minIso}
         maxIso={maxIso}
         onApply={(from, to) => {
            onChange({ from, to })
            setOpen(false)
         }}
      />
   )

   return (
      <Popover
         open={open}
         onOpenChange={(nextOpen) => {
            setOpen(nextOpen)
            if (nextOpen && expandableCustom) setCustomOpen(customSelected)
         }}
      >
         <PopoverTrigger asChild>
            <Button
               type="button"
               variant={triggerVariant}
               size={triggerSize}
               disabled={disabled}
               aria-label={label}
               aria-expanded={open}
               className={cn(
                  'min-w-0 cursor-pointer justify-between gap-2 font-normal tabular-nums',
                  triggerVariant === 'ghost' &&
                     'border-transparent bg-muted shadow-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0',
                  triggerClassName
               )}
            >
               <span className="flex min-w-0 items-center gap-2">
                  <CalendarDays
                     className="h-4 w-4 shrink-0 text-muted-foreground"
                     aria-hidden
                  />
                  <span
                     className={cn(
                        'truncate',
                        !rangeLabel && !triggerLabel && 'text-muted-foreground',
                        compactTrigger && 'hidden min-[420px]:inline'
                     )}
                  >
                     {shownLabel}
                  </span>
               </span>
               <ChevronDown
                  className={cn(
                     'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                     open && 'rotate-180'
                  )}
                  aria-hidden
               />
            </Button>
         </PopoverTrigger>
         <PopoverContent
            align={align}
            className="max-h-[85dvh] w-auto max-w-80 overflow-y-auto p-2"
         >
            {presets && expandableCustom ? (
               <>
                  <PresetMenu
                     presets={presets}
                     customSelected={customSelected}
                     customLabel={t('custom')}
                     onPreset={(preset) => {
                        setCustomOpen(false)
                        setOpen(false)
                        preset.onSelect()
                     }}
                     onToggleCustom={() => {
                        setCustomOpen((current) => !current)
                     }}
                  />
                  {customOpen ? (
                     <div className="mt-2 border-t border-border pt-2">
                        {calendar}
                     </div>
                  ) : null}
               </>
            ) : (
               <>
                  {presets && presets.length > 0 ? (
                     <PresetChips
                        presets={presets}
                        onPreset={(preset) => {
                           preset.onSelect()
                           setOpen(false)
                        }}
                     />
                  ) : null}
                  {calendar}
               </>
            )}
            {clearable && hasValue ? (
               <div className="mt-2 border-t border-border pt-2">
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     className="w-full cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive"
                     onClick={() => {
                        onChange({ from: null, to: null })
                        setOpen(false)
                     }}
                  >
                     {t('clear')}
                  </Button>
               </div>
            ) : null}
         </PopoverContent>
      </Popover>
   )
}

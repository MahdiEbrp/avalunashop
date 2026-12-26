'use client'

import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import type { RangeKey } from '@/lib/dashboard-range'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'

const CUSTOM = 'custom' as const

const PRESETS: RangeKey[] = ['today', '7d', '30d']

/**
 * Period picker for the dashboard: «امروز», «۷ روز اخیر», «۳۰ روز اخیر» or a
 * custom Jalali range. Selecting a preset navigates to `/admin?range=…`; the
 * server re-renders every card, table and chart from the same URL. The
 * popover/calendar itself is the shared `JalaliDateRangeField`.
 */
export const RangeSelector = ({
   range,
   from,
   to,
   customLabel,
}: Readonly<{
   range: RangeKey
   /** Gregorian ISO bounds for the calendar prefill, only for `custom`. */
   from?: string
   to?: string
   /** Preformatted «۱۰ آبان – ۱۵ آبان» label for a custom range. */
   customLabel?: string
}>) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminDashboard_range)
   const router = useRouter()

   const label = range === CUSTOM && customLabel ? customLabel : t(range)

   return (
      <JalaliDateRangeField
         value={{ from: from ?? null, to: to ?? null }}
         onChange={({ from: fromIso, to: toIso }) => {
            if (fromIso && toIso) {
               router.push(`/admin?range=custom&from=${fromIso}&to=${toIso}`)
            }
         }}
         label={t('selectRange')}
         triggerLabel={label}
         triggerVariant="outline"
         triggerSize="sm"
         compactTrigger
         align="end"
         expandableCustom
         customSelected={range === CUSTOM}
         presets={PRESETS.map((preset) => ({
            key: preset,
            label: t(preset),
            selected: range === preset,
            onSelect: () => {
               router.push(`/admin?range=${preset}`)
            },
         }))}
      />
   )
}

'use client'

import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'

/**
 * HH:MM:SS countdown shown as three white pills on the Amazing Offers
 * gradient. Digits render only after mount — computing them during SSR would
 * produce hydration mismatch by a second.
 */

const FA_LOCALE = 'fa-IR'
const COUNTDOWN_NAMESPACE = 'countdownTimer'
const DIGITS_PER_UNIT = 2
const COUNTDOWN_SEPARATOR_COUNT = 2
const MAX_UNIT = 99
const MILLISECONDS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * SECONDS_PER_MINUTE

const faUnit = new Intl.NumberFormat(FA_LOCALE, {
   useGrouping: false,
   minimumIntegerDigits: DIGITS_PER_UNIT,
})

function pad(value: number): string {
   return faUnit.format(Math.min(MAX_UNIT, Math.max(0, value)))
}

export function splitRemaining(remainingMs: number): {
   hours: number
   minutes: number
   seconds: number
} {
   const totalSeconds = Math.max(
      0,
      Math.floor(remainingMs / MILLISECONDS_PER_SECOND)
   )
   return {
      hours: Math.floor(totalSeconds / SECONDS_PER_HOUR),
      minutes: Math.floor(
         (totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE
      ),
      seconds: totalSeconds % SECONDS_PER_MINUTE,
   }
}

export function CountdownTimer({
   endsAt,
   className,
   onExpire,
   ariaLabel,
}: Readonly<{
   /** ISO-8601 string, timestamp (ms) or Date. */
   endsAt: string | number | Date
   className?: string
   onExpire?: () => void
   ariaLabel?: string
}>) {
   const t = useTranslations(COUNTDOWN_NAMESPACE)
   const target = useMemo(() => new Date(endsAt).getTime(), [endsAt])
   const [now, setNow] = useState<number | null>(null)

   useEffect(() => {
      /* First tick is deferred a macrotask so mount never setStates synchronously */
      const tick = () => {
         setNow(Date.now())
      }
      const immediate = globalThis.setTimeout(tick, 0)
      const id = globalThis.setInterval(tick, MILLISECONDS_PER_SECOND)
      return () => {
         globalThis.clearTimeout(immediate)
         globalThis.clearInterval(id)
      }
   }, [target])

   const remaining = now === null ? null : target - now
   const expired = remaining !== null && remaining <= 0

   useEffect(() => {
      if (expired) onExpire?.()
   }, [expired, onExpire])

   const { hours, minutes, seconds } = splitRemaining(remaining ?? 0)

   return (
      <div
         role="timer"
         aria-label={ariaLabel}
         aria-live="off"
         dir="ltr"
         className={cn('inline-flex items-center gap-1', className)}
      >
         {[pad(hours), pad(minutes), pad(seconds)].map((unit, index) => (
            <span key={index} className="flex items-center gap-1">
               <span className="inline-flex min-w-7 items-center justify-center rounded-md bg-white px-1.5 py-0.5 text-sm font-bold tabular-nums text-digikala shadow-sm">
                  {now === null ? t('placeholder') : unit}
               </span>
               {index < COUNTDOWN_SEPARATOR_COUNT ? (
                  <span
                     aria-hidden="true"
                     className="text-sm font-black text-white"
                  >
                     {t('separator')}
                  </span>
               ) : null}
            </span>
         ))}
      </div>
   )
}

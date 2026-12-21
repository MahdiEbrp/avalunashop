const CONTRACT_PREFERS_REDUCED_MOTION_REDUCE =
   '(prefers-reduced-motion: reduce)' as const
const CONTRACT_AUTO = 'auto' as const
const CONTRACT_SMOOTH = 'smooth' as const

/** Read at interaction time so a changed OS preference takes effect immediately. */
export function preferredScrollBehavior(): ScrollBehavior {
   return globalThis.matchMedia(CONTRACT_PREFERS_REDUCED_MOTION_REDUCE).matches
      ? CONTRACT_AUTO
      : CONTRACT_SMOOTH
}

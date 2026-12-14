/** Read at interaction time so a changed OS preference takes effect immediately. */
export function preferredScrollBehavior(): ScrollBehavior {
   return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth'
}

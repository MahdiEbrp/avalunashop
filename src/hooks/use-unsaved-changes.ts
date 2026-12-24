import { useEffect } from 'react'

const CONTRACT_BEFOREUNLOAD = 'beforeunload' as const

/**
 * Warns the user before the window unloads while a form is dirty.
 * @param isDirty true when the form holds changes that are not stored yet.
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
   useEffect(() => {
      if (!isDirty) return
      function onBeforeUnload(event: BeforeUnloadEvent) {
         event.preventDefault()
      }
      globalThis.addEventListener(CONTRACT_BEFOREUNLOAD, onBeforeUnload)
      return () => {
         globalThis.removeEventListener(CONTRACT_BEFOREUNLOAD, onBeforeUnload)
      }
   }, [isDirty])
}

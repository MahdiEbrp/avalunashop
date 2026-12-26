import { useEffect } from 'react'

const CONTRACT_BEFOREUNLOAD = 'beforeunload' as const
const CONTRACT_CLICK = 'click' as const
const SELF_TARGET = '_self' as const
const ANCHOR_SELECTOR = 'a[href]' as const
const DOWNLOAD_ATTRIBUTE = 'download' as const

/**
 * Clicks the operator has already approved leaving through. Several dirty
 * forms can share one page (the category-menu screen has three), and each
 * registers its own guard; without this the same click would ask once per
 * form. A WeakSet keyed by the event object dedupes them and lets the
 * entry be collected with the event.
 */
const approvedLeaves = new WeakSet<MouseEvent>()

/**
 * Warns the user before leaving a dirty form.
 *
 * `beforeunload` alone only covers tab close and reload. In-app navigation
 * through a link never unloads the window, so a dirty settings form used
 * to lose its edits silently when the operator clicked the settings
 * sub-nav. When `message` is given, a capture-phase click listener also
 * intercepts same-origin link clicks that would change the page and asks
 * first; cancelling stops the click before the router sees it.
 *
 * @param isDirty true when the form holds changes that are not stored yet.
 * @param message confirmation text for in-app navigation; omit to guard
 *                only the window unload, as before.
 */
export function useUnsavedChangesGuard(isDirty: boolean, message?: string) {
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

   useEffect(() => {
      if (!isDirty || !message) return
      function onClick(event: MouseEvent) {
         if (approvedLeaves.has(event)) return
         /* Only a plain primary click navigates in place. Modified clicks
            open a new tab and leave this form untouched, so they must not
            be interrupted. */
         if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
         ) {
            return
         }
         const target = event.target
         if (!(target instanceof Element)) return
         const anchor = target.closest(ANCHOR_SELECTOR)
         if (!(anchor instanceof HTMLAnchorElement)) return
         if (
            (anchor.target && anchor.target !== SELF_TARGET) ||
            anchor.hasAttribute(DOWNLOAD_ATTRIBUTE)
         ) {
            return
         }
         const destination = new URL(anchor.href, globalThis.location.href)
         /* External links, mailto:/tel: and hash-only jumps do not discard
            the form through the router; a different path or query does. */
         if (destination.origin !== globalThis.location.origin) return
         if (
            destination.pathname === globalThis.location.pathname &&
            destination.search === globalThis.location.search
         ) {
            return
         }
         /* A navigation guard must answer synchronously, before the
            router acts on the click; an app Dialog cannot block it. */
         // eslint-disable-next-line design-system/no-native-controls -- synchronous leave confirmation, see above
         if (globalThis.confirm(message)) {
            approvedLeaves.add(event)
            return
         }
         event.preventDefault()
         event.stopPropagation()
      }
      document.addEventListener(CONTRACT_CLICK, onClick, true)
      return () => {
         document.removeEventListener(CONTRACT_CLICK, onClick, true)
      }
   }, [isDirty, message])
}

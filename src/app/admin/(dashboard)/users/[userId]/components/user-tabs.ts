/**
 * The tabs of a user's file, shared by the server page and the client tab bar.
 *
 * This module must stay free of `'use client'`: the server page calls
 * `isUserTab` to resolve the `tab` search param, and a plain function exported
 * from a client module cannot be called on the server — Next replaces it with
 * a client reference and the render crashes with "Attempted to call
 * isUserTab() from the server but isUserTab is on the client". Only the
 * `UserTabs` component itself belongs in the client module.
 *
 * `access` is only offered for an account that holds a role, and `security` is
 * the reader's own tab: the tab bar receives those decisions as props, because
 * it has no business knowing about the permission matrix.
 */
export const USER_TABS = [
   'overview',
   'orders',
   'addresses',
   'payments',
   'reviews',
   /* Administrators only, and it appears on someone else's file: it is where
      their roles change. */
   'access',
   'activity',
   /* The reader's own account only: password, sessions and the manual
      verification actions. It is hidden, not disabled, for another user's file
      — this tab changes how the *viewer* signs in. */
   'security',
] as const
export type UserTab = (typeof USER_TABS)[number]

export function isUserTab(value: unknown): value is UserTab {
   return (
      typeof value === 'string' &&
      (USER_TABS as readonly string[]).includes(value)
   )
}

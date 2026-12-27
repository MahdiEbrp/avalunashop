/** Username door chosen, or the only door left open. */
export function usernameSubtitle(
   method: string | undefined,
   policy: {
      emailLoginEnabled: boolean
      phoneLoginEnabled: boolean
      usernameLoginEnabled: boolean
   } | null
): boolean {
   if (method === 'username') return policy?.usernameLoginEnabled !== false
   return Boolean(
      policy?.usernameLoginEnabled &&
      !policy.emailLoginEnabled &&
      !policy.phoneLoginEnabled
   )
}

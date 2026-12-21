const USER_ROLE_HEADER = 'X-USER-ROLE' as const
const ADMIN_ROLE = 'admin' as const
const USER_ID_HEADER = 'X-USER-ID' as const

/**
 * Second layer behind `proxy.ts`. The proxy verifies the JWT and stamps
 * `X-USER-ID` and `X-USER-ROLE` from it; the proxy also strips those headers
 * from every public path, so a client cannot inject them there. A route that
 * is ever reached without the proxy still refuses unless the role is `admin`.
 */
export function adminId(req: Request): string | null {
   if (req.headers.get(USER_ROLE_HEADER) !== ADMIN_ROLE) return null

   return req.headers.get(USER_ID_HEADER) || null
}

import { JWT_AUDIENCE, JWT_ISSUER, signJWT } from '@/lib/jwt'
import * as sessionStore from '@/lib/session-store'
import { revokeTokenJti } from '@/lib/session-store'
import { proxy } from '@/proxy'
import { NextRequest } from 'next/server'
import { createHash } from 'node:crypto'

const statusOf = async (pending: Promise<Response>) => {
   const response = await pending
   return response.status
}

const tokenFor = (sub: string, role: 'user' | 'admin') =>
   signJWT({ sub, role }, { exp: '5m' })

const request = (
   path: string,
   init: {
      cookie?: string
      authorization?: string
      method?: string
      headers?: Record<string, string>
      body?: string
   } = {}
) => {
   const headers = new Headers(init.headers)

   if (init.cookie) headers.set('cookie', init.cookie)
   if (init.authorization) headers.set('authorization', init.authorization)

   return new NextRequest(`http://localhost:3000${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body,
   })
}

const redirectTarget = (response: Response) =>
   new URL(response.headers.get('location') ?? 'http://localhost').pathname

describe('proxy — public routes & CSRF guard', () => {
   it('requires and verifies the page-scoped hash for browser API writes', async () => {
      const pageId = '123e4567-e89b-42d3-a456-426614174000'
      const body = JSON.stringify({ action: 'logout' })
      const path = '/api/auth/logout'
      const headers = {
         origin: 'http://localhost:3000',
         'content-type': 'application/json',
         'sec-fetch-site': 'same-origin',
         'X-Page-Operation': pageId,
      }
      const missing = await proxy(
         request(path, { method: 'POST', body, headers })
      )
      expect(missing.status).toBe(400)
      await expect(missing.json()).resolves.toEqual({
         message: 'REQUEST_HASH_REQUIRED',
      })

      const wrong = await proxy(
         request(path, {
            method: 'POST',
            body,
            headers: { ...headers, 'X-Request-Hash': 'a'.repeat(64) },
         })
      )
      expect(wrong.status).toBe(400)
      await expect(wrong.json()).resolves.toEqual({
         message: 'REQUEST_HASH_MISMATCH',
      })

      const hash = createHash('sha256')
         .update(JSON.stringify([pageId, 'POST', path]) + ':')
         .update(body)
         .digest('hex')
      const accepted = await proxy(
         request(path, {
            method: 'POST',
            body,
            headers: { ...headers, 'X-Request-Hash': hash },
         })
      )
      expect(accepted.status).toBe(200)
   })

   it.each([
      '/admin/login',
      '/api/auth/otp/email/try',
      '/api/auth/logout',
      '/api/admin/auth/otp/email/verify',
      '/api/admin/auth/logout',
      '/api/payments/tabapay/callback',
      '/api/health',
      '/api/products/suggest',
   ])('lets %s through without a token', async (path) => {
      const response = await proxy(request(path))

      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
   })

   it('lets custom icon images through without a token', async () => {
      /* `<img src="/api/icons/<id>">` renders in the drawer for guests and
         in the admin panel where only the admin cookie exists — neither
         carries the user token this proxy reads for non-admin APIs, so a
         non-public icon route answers 401 JSON and every custom icon is a
         broken image. The bytes are allowlist-sanitized at upload and
         served with a sandbox CSP, so the read is public like any image. */
      const response = await proxy(request('/api/icons/clx1234567890abcdef'))

      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-next')).toBe('1')
   })

   it('keeps icon writes and look-alike paths behind auth', async () => {
      const write = await proxy(
         request('/api/icons/clx1234567890abcdef', { method: 'POST' })
      )
      expect(write.status).toBe(401)

      const lookalike = await proxy(request('/api/iconsXYZ/clx1234567890'))
      expect(lookalike.status).toBe(401)

      const nested = await proxy(
         request('/api/icons/clx1234567890abcdef/extra')
      )
      expect(nested.status).toBe(401)
   })

   it('still forwards the request id headers for public routes', async () => {
      const response = await proxy(request('/api/health'))

      expect(response.headers.get('x-middleware-next')).toBe('1')
   })

   it('blocks cross-site or non-JSON mutating API requests via CSRF guard', async () => {
      const crossSite = await proxy(
         request('/api/auth/logout', {
            method: 'POST',
            headers: {
               origin: 'https://evil.example',
               'content-type': 'application/json',
            },
            body: '{}',
         })
      )
      expect(crossSite.status).toBe(403)

      const formPost = await proxy(
         request('/api/auth/otp/email/verify', {
            method: 'POST',
            headers: {
               origin: 'http://localhost:3000',
               'content-type': 'application/x-www-form-urlencoded',
            },
            body: 'email=a@b.co&otp=123456',
         })
      )
      expect(formPost.status).toBe(415)
   })

   it('exempts /api/internal/* from browser CSRF checks so cron jobs can POST without JSON body', async () => {
      const cronRes = await proxy(
         request('/api/internal/orders/reconcile-pending', {
            method: 'POST',
            authorization: 'Bearer cron-secret',
         })
      )
      expect(cronRes.status).toBe(200)
   })

   it('leaves /api/health rate limiting to the route, so a probe spends one bucket', async () => {
      /* The route limits itself; counting the probe here as well halved the
         documented 60/min budget and produced a 429 the route never issued. */
      for (let i = 0; i < 120; i += 1) {
         const ok = await proxy(
            request('/api/health', {
               headers: { 'x-real-ip': '198.51.100.88' },
            })
         )
         expect(ok.status).toBe(200)
      }
   })
})

describe('proxy — install surface', () => {
   it.each([
      '/install',
      '/api/install/status',
      '/api/install/test-email',
      '/api/install/complete',
   ])('leaves %s to its own server-side install guard', async (path) => {
      const response = await proxy(request(path))

      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
   })

   it('does not open look-alike install paths', async () => {
      expect(await statusOf(proxy(request('/api/install/other')))).toBe(401)

      /* `/install/../admin` is normalised to `/admin` before the proxy sees it,
         so traversal cannot borrow the wizard's public status. */
      const traversal = await proxy(request('/install/../admin'))

      expect(traversal.status).toBe(307)
      expect(redirectTarget(traversal)).toBe('/admin/login')
   })

   it('strips client-supplied identity headers from the wizard page', async () => {
      const response = await proxy(
         request('/install', {
            headers: { 'X-USER-ID': 'owner-1', 'X-USER-ROLE': 'admin' },
         })
      )

      expect(response.headers.get('x-middleware-request-x-user-id')).toBeNull()
      expect(
         response.headers.get('x-middleware-request-x-user-role')
      ).toBeNull()
   })
})

describe('proxy — anonymous visitors', () => {
   it('sends a storefront page to /login', async () => {
      const response = await proxy(request('/profile/orders'))

      expect(response.status).toBe(307)
      expect(redirectTarget(response)).toBe('/login')
   })

   it('sends an admin page to /admin/login', async () => {
      const response = await proxy(request('/admin/products'))

      expect(redirectTarget(response)).toBe('/admin/login')
   })

   it('answers the storefront API with a 401 JSON body', async () => {
      const response = await proxy(request('/api/cart'))
      const body = (await response.json()) as {
         message: string
         status: string
      }

      expect(response.status).toBe(401)
      expect(response.headers.get('content-type')).toBe('application/json')
      expect(body).toEqual({
         status: 'fail',
         message: 'INVALID TOKEN',
         errors: null,
      })
   })

   it('answers the admin API with a 401 JSON body', async () => {
      const response = await proxy(request('/api/admin/products'))

      expect(response.status).toBe(401)
   })
})

describe('proxy — storefront session & rate limits', () => {
   it('forwards the user id to the route handler', async () => {
      const token = await tokenFor('user-1', 'user')
      const response = await proxy(
         request('/api/cart', { cookie: `token=${token}` })
      )

      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-next')).toBe('1')
      expect(response.headers.get('x-middleware-request-x-user-id')).toBe(
         'user-1'
      )
   })

   it('accepts a bearer token as well as a cookie', async () => {
      const token = await tokenFor('user-2', 'user')
      const response = await proxy(
         request('/profile/edit', { authorization: `Bearer ${token}` })
      )

      expect(response.headers.get('x-middleware-request-x-user-id')).toBe(
         'user-2'
      )
   })

   it('refuses the admin panel for a storefront session', async () => {
      const token = await tokenFor('user-1', 'user')
      const response = await proxy(
         request('/admin/users', { cookie: `token=${token}` })
      )

      expect(redirectTarget(response)).toBe('/admin/login')
   })

   it('refuses the admin API for a storefront session with a JSON 401', async () => {
      const token = await tokenFor('user-1', 'user')
      const response = await proxy(
         request('/api/admin/users', { cookie: `token=${token}` })
      )
      const body = (await response.json()) as { message: string }

      expect(response.status).toBe(401)
      expect(body.message).toBe('ADMIN ROLE REQUIRED')
   })

   it('does not clear a valid storefront token it merely refused for admin', async () => {
      const token = await tokenFor('user-1', 'user')
      const response = await proxy(
         request('/admin', { cookie: `token=${token}` })
      )

      expect(response.headers.get('set-cookie') ?? '').not.toContain('token=;')
   })

   it('enforces checkout and general storefront mutation rate limits', async () => {
      const token = await tokenFor('user-rl', 'user')
      const mutInit = {
         method: 'POST',
         cookie: `token=${token}`,
         headers: {
            origin: 'http://localhost:3000',
            'content-type': 'application/json',
         },
         body: '{}',
      }

      for (let i = 0; i < 10; i += 1) {
         const ok = await proxy(request('/api/orders', mutInit))
         expect(ok.status).toBe(200)
      }
      const blockedCheckout = await proxy(request('/api/orders', mutInit))
      expect(blockedCheckout.status).toBe(429)

      for (let i = 0; i < 40; i += 1) {
         const ok = await proxy(request('/api/cart', mutInit))
         expect(ok.status).toBe(200)
      }
      const blockedCart = await proxy(request('/api/cart', mutInit))
      expect(blockedCart.status).toBe(429)
   })
})

describe('proxy — admin session & admin-token cookie isolation', () => {
   it('prefers admin-token on /admin routes even when a storefront token cookie is also present', async () => {
      const userToken = await tokenFor('user-1', 'user')
      const adminToken = await tokenFor('owner-1', 'admin')
      const response = await proxy(
         request('/admin/products', {
            cookie: `token=${userToken}; admin-token=${adminToken}`,
         })
      )

      expect(response.headers.get('x-middleware-request-x-user-id')).toBe(
         'owner-1'
      )
      expect(response.headers.get('x-middleware-request-x-user-role')).toBe(
         'admin'
      )
   })

   it('lets an admin call the admin API and rate-limits admin write floods', async () => {
      const token = await tokenFor('owner-1', 'admin')
      const response = await proxy(
         request('/api/admin/products', { cookie: `admin-token=${token}` })
      )
      expect(response.headers.get('x-middleware-next')).toBe('1')

      const mutInit = {
         method: 'POST',
         cookie: `admin-token=${token}`,
         headers: {
            origin: 'http://localhost:3000',
            'content-type': 'application/json',
         },
         body: '{}',
      }
      for (let i = 0; i < 60; i += 1) {
         const ok = await proxy(request('/api/admin/products', mutInit))
         expect(ok.status).toBe(200)
      }
      const blockedAdmin = await proxy(request('/api/admin/products', mutInit))
      expect(blockedAdmin.status).toBe(429)
   })
})

describe('proxy — broken, refresh, and revoked sessions', () => {
   it('clears the cookies and redirects a page when the token does not verify', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })

      const response = await proxy(
         request('/profile/edit', { cookie: 'token=garbage' })
      )

      expect(redirectTarget(response)).toBe('/login')
      const setCookie = response.headers.getSetCookie().join(';')
      expect(setCookie).toContain('token=')
      expect(setCookie).toContain('logged-in=')
   })

   it('clears admin cookies and redirects to /admin/login for broken admin sessions', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })

      const response = await proxy(
         request('/admin/orders', { cookie: 'admin-token=garbage' })
      )

      expect(redirectTarget(response)).toBe('/admin/login')
      const setCookie = response.headers.getSetCookie().join(';')
      expect(setCookie).toContain('admin-token=')
   })

   it('answers the API with a JSON 401 for a broken token', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {
         /* noop */
      })

      const response = await proxy(
         request('/api/orders', { cookie: 'token=garbage' })
      )
      const body = (await response.json()) as { message: string }

      expect(response.status).toBe(401)
      expect(body.message).toBe('UNAUTHORIZED')
   })

   it('rejects a refresh token presented as an access token', async () => {
      const refresh = await signJWT(
         { sub: 'user-1', role: 'user', type: 'refresh' },
         { exp: '7d' }
      )
      const apiRes = await proxy(
         request('/api/cart', { cookie: `token=${refresh}` })
      )
      expect(apiRes.status).toBe(401)

      const pageRes = await proxy(
         request('/profile/orders', { cookie: `token=${refresh}` })
      )
      expect(redirectTarget(pageRes)).toBe('/login')
   })

   it('rejects a revoked session token immediately', async () => {
      const token = await signJWT(
         { sub: 'user-revoked', role: 'user' },
         { exp: '5m', jti: 'revoked-jti' }
      )
      await revokeTokenJti('revoked-jti', Math.floor(Date.now() / 1000) + 300)

      const apiRes = await proxy(
         request('/api/cart', { cookie: `token=${token}` })
      )
      expect(apiRes.status).toBe(401)

      const pageRes = await proxy(
         request('/profile/orders', { cookie: `token=${token}` })
      )
      expect(redirectTarget(pageRes)).toBe('/login')
   })

   it('rejects a token that verifies but carries no subject on both API and page routes', async () => {
      const { SignJWT } = await import('jose')
      const subjectless = await new SignJWT({ role: 'user' })
         .setProtectedHeader({ alg: 'HS256' })
         .setIssuer(JWT_ISSUER)
         .setAudience(JWT_AUDIENCE)
         .setExpirationTime('5m')
         .sign(new TextEncoder().encode(process.env.JWT_SECRET_KEY))

      const apiRes = await proxy(
         request('/api/cart', { cookie: `token=${subjectless}` })
      )
      expect(apiRes.status).toBe(401)

      const pageRes = await proxy(
         request('/profile/edit', { cookie: `token=${subjectless}` })
      )
      expect(redirectTarget(pageRes)).toBe('/login')
   })
})

describe('proxy — matcher & identity headers', () => {
   it('covers the three protected trees plus the install surface', async () => {
      const { config } = await import('@/proxy')

      expect(config.matcher).toEqual([
         '/profile/:path*',
         '/admin/:path*',
         '/api/:path*',
         '/install',
      ])
   })

   it('lets the cron route through on its own bearer check', async () => {
      const response = await proxy(
         request('/api/internal/orders/reconcile-pending')
      )

      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-next')).toBe('1')
   })

   it('keeps the customer password change behind a session', async () => {
      /* Login and register are public; changing your own password is not —
         the handler trusts the identity headers this proxy stamps. */
      expect(
         await statusOf(
            proxy(request('/api/auth/password/login', { method: 'POST' }))
         )
      ).toBe(200)
      const change = await proxy(
         request('/api/auth/password/change', {
            method: 'POST',
            headers: { 'x-user-id': 'attacker', 'x-user-role': 'user' },
         })
      )
      expect(change.status).toBe(401)
   })

   it('treats the exact public prefixes as public, but not look-alikes', async () => {
      expect(await statusOf(proxy(request('/api/auth')))).toBe(200)
      expect(await statusOf(proxy(request('/api/internal')))).toBe(200)

      const lookalike = await proxy(request('/api/authorized-only'))
      expect(lookalike.status).toBe(401)
   })

   it('strips client-supplied identity headers on public routes', async () => {
      const response = await proxy(
         request('/api/internal/orders/reconcile-pending', {
            headers: {
               'x-user-id': 'attacker',
               'x-user-role': 'admin',
            },
         })
      )

      expect(response.headers.get('x-middleware-request-x-user-id')).toBeNull()
      expect(
         response.headers.get('x-middleware-request-x-user-role')
      ).toBeNull()
   })

   it('stamps the verified role on a storefront session and overwrites a forged one', async () => {
      const token = await tokenFor('user-7', 'user')
      const response = await proxy(
         request('/api/cart', {
            cookie: `token=${token}`,
            headers: {
               'x-user-id': 'someone-else',
               'x-user-role': 'admin',
            },
         })
      )

      expect(response.headers.get('x-middleware-request-x-user-id')).toBe(
         'user-7'
      )
      expect(response.headers.get('x-middleware-request-x-user-role')).toBe(
         'user'
      )
   })

   it('stamps the admin role for an admin session', async () => {
      const token = await tokenFor('owner-9', 'admin')
      const response = await proxy(
         request('/api/admin/products', { cookie: `token=${token}` })
      )

      expect(response.headers.get('x-middleware-request-x-user-role')).toBe(
         'admin'
      )
   })

   it('defaults the role to user when a verified token carries none', async () => {
      const { SignJWT } = await import('jose')
      const roleless = await new SignJWT({})
         .setProtectedHeader({ alg: 'HS256' })
         .setIssuer(JWT_ISSUER)
         .setAudience(JWT_AUDIENCE)
         .setSubject('user-10')
         .setExpirationTime('5m')
         .sign(new TextEncoder().encode(process.env.JWT_SECRET_KEY))

      const response = await proxy(
         request('/api/cart', { cookie: `token=${roleless}` })
      )

      expect(response.headers.get('x-middleware-request-x-user-role')).toBe(
         'user'
      )
   })

   it('treats DELETE /api/subscription/email as public unsubscribe while requiring auth on POST', async () => {
      const delRes = await proxy(
         request('/api/subscription/email', {
            method: 'DELETE',
            headers: {
               origin: 'http://localhost:3000',
               'content-type': 'application/json',
            },
         })
      )
      expect(delRes.headers.get('x-middleware-next')).toBe('1')

      const postRes = await proxy(
         request('/api/subscription/email', {
            method: 'POST',
            headers: {
               origin: 'http://localhost:3000',
               'content-type': 'application/json',
            },
         })
      )
      expect(postRes.status).toBe(401)
   })
})

describe('proxy — session store outage', () => {
   /* A Redis blip is not a bad token. Before this split, every `isSessionRevoked`
      failure landed in the generic catch: 401 on every API call and every cookie
      deleted on every page, so the whole shop was logged out — and stayed logged
      out after Redis came back. */
   beforeEach(() => {
      vi.spyOn(sessionStore, 'isSessionRevoked').mockRejectedValue(
         new Error('redis down')
      )
   })

   afterEach(() => {
      vi.restoreAllMocks()
   })

   it('answers an authenticated API call with 503, not 401', async () => {
      const token = await tokenFor('u1', 'user')
      const response = await proxy(
         request('/api/cart', { authorization: `Bearer ${token}` })
      )

      expect(response.status).toBe(503)
      await expect(response.json()).resolves.toMatchObject({
         message: 'SESSION_STORE_UNAVAILABLE',
      })
      expect(response.headers.getSetCookie()).toEqual([])
   })

   it('never clears the session cookies of a page request', async () => {
      const token = await tokenFor('u1', 'user')
      const response = await proxy(
         request('/profile/orders', { cookie: `token=${token}` })
      )

      expect(response.status).toBe(503)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.getSetCookie()).toEqual([])
      expect(response.headers.get('retry-after')).toBe('30')
      expect(response.headers.get('cache-control')).toBe('no-store')
   })

   it('still answers 401 for a genuinely broken token', async () => {
      const response = await proxy(
         request('/api/cart', { authorization: 'Bearer not-a-jwt' })
      )

      expect(response.status).toBe(401)
   })

   it('answers 503 for a mutation when only the rate limiter is unreachable', async () => {
      vi.restoreAllMocks()
      const token = await tokenFor('u1', 'user')
      vi.spyOn(sessionStore, 'isSessionRevoked').mockResolvedValue(false)
      const rateLimit = await import('@/lib/rate-limit')
      vi.spyOn(rateLimit, 'consume').mockRejectedValue(new Error('redis down'))

      const response = await proxy(
         request('/api/cart', {
            method: 'POST',
            cookie: `token=${token}`,
            headers: {
               origin: 'http://localhost:3000',
               'content-type': 'application/json',
            },
         })
      )

      expect(response.status).toBe(503)
   })
})

it('allows only GET autocomplete anonymously and strips forged identity headers', async () => {
   const response = await proxy(
      request('/api/products/suggest?q=shoe', {
         headers: { 'X-USER-ID': 'forged', 'X-USER-ROLE': 'admin' },
      })
   )
   expect(response.status).toBe(200)
   expect(response.headers.get('x-middleware-request-x-user-id')).toBeNull()
   expect(response.headers.get('x-middleware-request-x-user-role')).toBeNull()
   expect(
      await statusOf(
         proxy(
            request('/api/products/suggest', {
               method: 'POST',
               headers: { 'content-type': 'application/json' },
               body: '{}',
            })
         )
      )
   ).toBe(401)
})

describe('public product review reads', () => {
   it('lets guests read reviews and removes forged identity headers', async () => {
      const response = await proxy(
         request('/api/products/p1/reviews', {
            headers: { 'X-USER-ID': 'forged', 'X-USER-ROLE': 'admin' },
         })
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-request-x-user-id')).toBeNull()
      expect(
         response.headers.get('x-middleware-request-x-user-role')
      ).toBeNull()
   })

   it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
      'keeps %s protected for guests',
      async (method) => {
         expect(
            await statusOf(
               proxy(
                  request('/api/products/p1/reviews', {
                     method,
                     headers: { 'content-type': 'application/json' },
                     body: '{}',
                  })
               )
            )
         ).toBe(401)
      }
   )

   it.each([
      '/api/products/p1/reviews/admin',
      '/api/products/p1',
      '/api/products/p1/reviews-extra',
   ])('does not expose adjacent route %s', async (path) => {
      expect(await statusOf(proxy(request(path)))).toBe(401)
   })
})

describe('self-credential paths are protected, not public auth flows', () => {
   it.each([
      '/api/admin/auth/change-password',
      '/api/admin/auth/credential-state',
      '/api/admin/auth/future-endpoint',
   ])('rejects forged identity on %s', async (path) => {
      const refused = await proxy(
         request(path, {
            headers: { 'x-user-id': 'attacker', 'x-user-role': 'admin' },
         })
      )
      expect(refused.status).toBe(401)
      const token = await tokenFor('staff-1', 'admin')
      const response = await proxy(
         request(path, { authorization: `Bearer ${token}` })
      )
      expect(response.headers.get('x-middleware-request-x-user-id')).toBe(
         'staff-1'
      )
      expect(response.headers.get('x-middleware-request-x-user-role')).toBe(
         'admin'
      )
   })
})

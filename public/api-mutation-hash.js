// Browser-only API write protocol. The page id is ephemeral: a navigation to
// another pathname starts a new operation scope, while a retry on this page
// keeps its identity. This hash is NOT a signature or an authentication token.
;(() => {
   if (typeof window === 'undefined' || !window.crypto?.subtle) return

   const originalFetch = window.fetch.bind(window)
   const methods = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
   const encoder = new TextEncoder()
   let pageId = window.crypto.randomUUID()
   let currentPage = window.location.pathname + window.location.search

   const rotateIfPageChanged = () => {
      const page = window.location.pathname + window.location.search
      if (page !== currentPage) {
         currentPage = page
         pageId = window.crypto.randomUUID()
      }
   }

   window.addEventListener('popstate', rotateIfPageChanged)
   for (const name of ['pushState', 'replaceState']) {
      const original = history[name]
      history[name] = function (...args) {
         const result = original.apply(this, args)
         rotateIfPageChanged()
         return result
      }
   }

   window.fetch = async (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (
         url.origin !== window.location.origin ||
         !url.pathname.startsWith('/api/') ||
         url.pathname.startsWith('/api/internal/') ||
         url.pathname === '/api/payments/tabapay/callback' ||
         !methods.has(request.method.toUpperCase())
      ) {
         return originalFetch(input, init)
      }

      rotateIfPageChanged()
      // Refresh rotates an HttpOnly cookie. Each rotation is a new operation,
      // even if the public URL and empty JSON body are identical.
      const operationPageId =
         url.pathname === '/api/auth/refresh'
            ? window.crypto.randomUUID()
            : pageId
      const bytes = new Uint8Array(await request.clone().arrayBuffer())
      const prefix = encoder.encode(
         JSON.stringify([
            operationPageId,
            request.method.toUpperCase(),
            url.pathname + url.search,
         ]) + ':'
      )
      const payload = new Uint8Array(prefix.length + bytes.length)
      payload.set(prefix)
      payload.set(bytes, prefix.length)
      const digest = await window.crypto.subtle.digest('SHA-256', payload)
      const hash = Array.from(new Uint8Array(digest), (byte) =>
         byte.toString(16).padStart(2, '0')
      ).join('')
      const headers = new Headers(request.headers)
      headers.set('X-Page-Operation', operationPageId)
      headers.set('X-Request-Hash', hash)
      return originalFetch(new Request(request, { headers }))
   }
})()

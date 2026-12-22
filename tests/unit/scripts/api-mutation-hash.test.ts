import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const SCRIPT = 'public/api-mutation-hash.js'

it('keeps a page-scoped hash for the same write, and changes it for body or page changes', async () => {
   const source = await readFile(SCRIPT, 'utf8')
   const sent: Request[] = []
   const location = { origin: 'https://shop.test', pathname: '/checkout', search: '' }
   const window = {
      crypto: globalThis.crypto,
      location,
      addEventListener: vi.fn(),
      fetch: (request: Request | string, _init?: RequestInit) => {
         if (typeof request !== 'string') sent.push(request)
         return Promise.resolve(new Response(null, { status: 204 }))
      },
   }
   const history = {
      pushState(_state: unknown, _unused: string, path: string) {
         location.pathname = path
      },
      replaceState(_state: unknown, _unused: string, path: string) {
         location.pathname = path
      },
   }
   // Browser Request accepts relative paths; Node's Request requires an origin.
   class BrowserRequest extends Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
         super(
            typeof input === 'string' ? new URL(input, location.origin) : input,
            init
         )
      }
   }
   // eslint-disable-next-line sonarjs/code-eval -- trusted repository asset executed in an isolated test VM
   runInNewContext(source, {
      window,
      history,
      Request: BrowserRequest,
      Headers,
      URL,
      Uint8Array,
      TextEncoder,
   })
   const write = (body: string) =>
      window.fetch('/api/cart', { method: 'POST', body })
   await write('first')
   await write('first')
   await write('changed')
   history.pushState(null, '', '/profile')
   await write('first')
   const hashes = sent.map((request) => request.headers.get('X-Request-Hash'))
   expect(hashes[0]).toEqual(expect.stringMatching(/^[0-9a-f]{64}$/))
   const expected = createHash('sha256')
      .update(
         JSON.stringify([
            sent[0].headers.get('X-Page-Operation'),
            'POST',
            '/api/cart',
         ]) + ':'
      )
      .update(await sent[0].clone().text())
      .digest('hex')
   expect(hashes[0]).toBe(expected)
   expect(hashes[1]).toBe(hashes[0])
   expect(hashes[2]).not.toBe(hashes[0])
   expect(hashes[3]).not.toBe(hashes[0])
   expect(sent[3].headers.get('X-Page-Operation')).not.toBe(
      sent[0].headers.get('X-Page-Operation')
   )
})

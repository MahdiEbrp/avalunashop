/* Optional self-hosted cache. All replicas must mount the SAME directory.
 * Vercel should keep its native distributed cache (leave this option unset).
 * Atomic renames prevent partially written entries; hashed names prevent paths
 * derived from URLs/tags from escaping the configured directory.
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { serialize, deserialize } from 'node:v8'

export default class SharedCacheHandler {
   constructor() {
      if (!process.env.NEXT_SHARED_CACHE_DIR) throw new Error('NEXT_SHARED_CACHE_DIR_REQUIRED')
      this.directory = resolve(process.env.NEXT_SHARED_CACHE_DIR)
   }
   path(kind, key) {
      return join(this.directory, `${kind}-${createHash('sha256').update(key).digest('hex')}`)
   }
   async read(path) {
      try { return deserialize(await readFile(path)) }
      catch (error) { if (error.code === 'ENOENT') return null; throw error }
   }
   async atomic(path, value) {
      await mkdir(this.directory, { recursive: true })
      const temporary = `${path}.${randomUUID()}`
      await writeFile(temporary, serialize(value))
      await rename(temporary, path)
   }
   async get(key, context = {}) {
      const entry = await this.read(this.path('entry', key))
      if (!entry) return null
      const tags = new Set([...(entry.tags ?? []), ...(context.tags ?? []), ...(context.softTags ?? [])])
      for (const tag of tags) {
         const invalidatedAt = await this.read(this.path('tag', tag))
         if (invalidatedAt !== null && invalidatedAt >= entry.lastModified) return null
      }
      return { value: entry.value, lastModified: entry.lastModified }
   }
   async set(key, value, context = {}) {
      await this.atomic(this.path('entry', key), { value, lastModified: Date.now(), tags: context.tags ?? [] })
   }
   async revalidateTag(tags) {
      await Promise.all((Array.isArray(tags) ? tags : [tags]).map((tag) => this.atomic(this.path('tag', tag), Date.now())))
   }
   resetRequestCache() {}
}

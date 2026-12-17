import { vi } from 'vitest'

/**
 * `next/cache` doubles. `unstable_cache` runs the callback once and remembers
 * the result so the cached catalogue helpers stay assertable.
 */
const memory = new Map<string, unknown>()
const tagsByKey = new Map<string, string[]>()
export const revalidateTag = vi.fn((tag: string, _profile?: unknown) => {
   for (const [key, tags] of tagsByKey)
      if (tags.includes(tag)) memory.delete(key)
})
export const revalidatePath = vi.fn()
export const updateTag = vi.fn()
export const refreshTag = vi.fn()

export function unstable_cache<T extends (...args: never[]) => unknown>(
   fn: T,
   keys: string[] = [],
   options: { tags?: string[]; revalidate?: number } = {}
) {
   return (async (...args: Parameters<T>) => {
      const cacheKey = `${keys.join(':')}:${JSON.stringify(args)}`

      tagsByKey.set(cacheKey, options.tags ?? [])
      if (!memory.has(cacheKey)) memory.set(cacheKey, await fn(...args))

      return memory.get(cacheKey)
   }) as T
}

export const cacheLife = vi.fn()
export const cacheTag = vi.fn()

export function resetCacheMock() {
   memory.clear()
   tagsByKey.clear()
   revalidateTag.mockClear()
   revalidatePath.mockClear()
}

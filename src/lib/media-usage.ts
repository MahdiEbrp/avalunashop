import { UPLOAD_FOLDER } from '@/lib/media-url'
import prisma from '@/lib/prisma'

export interface MediaUsage {
   kind:
      | 'product'
      | 'variant'
      | 'category'
      | 'brand'
      | 'banner'
      | 'blog'
      | 'content'
   id: string
   label: string
   href: string
}

export interface MediaUsageAsset {
   id: string
   url: string
   pathname: string
}

function normalizeUrl(value: string): string {
   try {
      const url = new URL(value)
      url.search = ''
      url.hash = ''
      return url.toString()
   } catch {
      return value.split(/[?#]/, 1)[0] ?? value
   }
}

function collectStrings(value: unknown, result: string[] = []): string[] {
   if (typeof value === 'string') result.push(value)
   else if (Array.isArray(value)) {
      for (const entry of value) collectStrings(entry, result)
   } else if (value && typeof value === 'object') {
      for (const entry of Object.values(value)) collectStrings(entry, result)
   }
   return result
}

function containsMediaUrl(
   value: string | null,
   candidates: Set<string>
): boolean {
   if (!value?.includes(UPLOAD_FOLDER)) return false
   let decoded: unknown = value
   try {
      decoded = JSON.parse(value) as unknown
   } catch {
      // Some content settings are plain strings containing an image URL.
   }
   return collectStrings(decoded).some((entry) =>
      candidates.has(normalizeUrl(entry))
   )
}

function createUsageIndexes(assets: readonly MediaUsageAsset[]) {
   const result = new Map<string, MediaUsage[]>(
      assets.map((asset) => [asset.id, []])
   )
   const candidates = new Map<string, Set<string>>()
   const idsByUrl = new Map<string, string[]>()
   for (const asset of assets) {
      const normalized = normalizeUrl(asset.url)
      candidates.set(asset.id, new Set([asset.url, normalized]))
      idsByUrl.set(normalized, [...(idsByUrl.get(normalized) ?? []), asset.id])
   }
   return { result, candidates, idsByUrl }
}

async function loadUsageRows(urls: string[]) {
   return Promise.all([
      prisma.product.findMany({
         where: { images: { hasSome: urls } },
         select: { id: true, title: true, images: true },
      }),
      prisma.productVariant.findMany({
         where: { image: { in: urls } },
         select: {
            id: true,
            productId: true,
            image: true,
            product: { select: { title: true } },
         },
      }),
      prisma.category.findMany({
         where: { image: { in: urls } },
         select: { id: true, title: true, image: true },
      }),
      prisma.brand.findMany({
         where: { logo: { in: urls } },
         select: { id: true, title: true, logo: true },
      }),
      prisma.banner.findMany({
         where: {
            OR: [{ image: { in: urls } }, { mobileImage: { in: urls } }],
         },
         select: { id: true, label: true, image: true, mobileImage: true },
      }),
      prisma.blog.findMany({
         where: { image: { in: urls } },
         select: { slug: true, title: true, image: true },
      }),
      prisma.appSetting.findMany({
         where: { value: { contains: UPLOAD_FOLDER } },
         select: { key: true, label: true, value: true },
      }),
   ])
}

function appendUsage(
   result: Map<string, MediaUsage[]>,
   idsByUrl: Map<string, string[]>,
   url: string | null,
   usage: MediaUsage
) {
   if (!url) return
   for (const id of idsByUrl.get(normalizeUrl(url)) ?? []) {
      result.get(id)?.push(usage)
   }
}

function appendEntityUsage(
   result: Map<string, MediaUsage[]>,
   idsByUrl: Map<string, string[]>,
   [products, variants, categories, brands, banners, blogs]: Awaited<
      ReturnType<typeof loadUsageRows>
   >
) {
   for (const row of products) {
      for (const image of row.images) {
         appendUsage(result, idsByUrl, image, {
            kind: 'product',
            id: row.id,
            label: row.title,
            href: `/admin/products/${encodeURIComponent(row.id)}`,
         })
      }
   }
   for (const row of variants) {
      appendUsage(result, idsByUrl, row.image, {
         kind: 'variant',
         id: row.id,
         label: row.product.title,
         href: `/admin/products/${encodeURIComponent(row.productId)}`,
      })
   }
   for (const row of categories) {
      appendUsage(result, idsByUrl, row.image, {
         kind: 'category',
         id: row.id,
         label: row.title,
         href: `/admin/categories/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of brands) {
      appendUsage(result, idsByUrl, row.logo, {
         kind: 'brand',
         id: row.id,
         label: row.title,
         href: `/admin/brands/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of banners) {
      const usage = {
         kind: 'banner' as const,
         id: row.id,
         label: row.label,
         href: '/admin/banners',
      }
      appendUsage(result, idsByUrl, row.image, usage)
      appendUsage(result, idsByUrl, row.mobileImage, usage)
   }
   for (const row of blogs) {
      appendUsage(result, idsByUrl, row.image, {
         kind: 'blog',
         id: row.slug,
         label: row.title,
         href: `/admin/blogs/${encodeURIComponent(row.slug)}`,
      })
   }
}

function appendContentUsage(
   result: Map<string, MediaUsage[]>,
   candidates: Map<string, Set<string>>,
   settings: Awaited<ReturnType<typeof loadUsageRows>>[6]
) {
   for (const row of settings) {
      if (!row.value) continue
      for (const [id, values] of candidates) {
         if (!containsMediaUrl(row.value, values)) continue
         result.get(id)?.push({
            kind: 'content',
            id: row.key,
            label: row.label ?? row.key,
            href: '/admin/settings/content',
         })
      }
   }
}

function deduplicateUsage(result: Map<string, MediaUsage[]>) {
   for (const [id, usage] of result) {
      const seen = new Set<string>()
      result.set(
         id,
         usage.filter((row) => {
            const key = `${row.kind}:${row.id}`
            if (seen.has(key)) return false
            seen.add(key)
            return true
         })
      )
   }
   return result
}

/** Batch form is used by the list route to avoid one set of queries per row. */
export async function findMediaUsageForAssets(
   assets: readonly MediaUsageAsset[]
): Promise<Map<string, MediaUsage[]>> {
   const indexes = createUsageIndexes(assets)
   if (assets.length === 0) return indexes.result

   const urls = [...new Set(assets.map(({ url }) => url))]
   const rows = await loadUsageRows(urls)
   appendEntityUsage(indexes.result, indexes.idsByUrl, rows)
   appendContentUsage(indexes.result, indexes.candidates, rows[6])
   return deduplicateUsage(indexes.result)
}

export async function findMediaUsage(
   asset: MediaUsageAsset
): Promise<MediaUsage[]> {
   const usageById = await findMediaUsageForAssets([asset])
   return usageById.get(asset.id) ?? []
}

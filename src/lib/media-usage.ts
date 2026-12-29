import { UPLOAD_FOLDER } from '@/lib/media-url'
import prisma from '@/lib/prisma'

export type MediaUsageKind =
   | 'product'
   | 'variant'
   | 'category'
   | 'brand'
   | 'banner'
   | 'story'
   | 'blog'
   | 'author'
   | 'owner'
   | 'file'
   | 'content'

export interface MediaUsage {
   kind: MediaUsageKind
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

/**
 * Whether a free-form text/JSON value references one of the candidate assets.
 * Matching is by substring, not equality: blog bodies and the storefront
 * content document embed URLs inside markdown/HTML strings, and Cloudinary
 * transformations rewrite the URL while keeping the public_id (`pathname`)
 * inside it. Either needle is enough to call the file used — a false
 * positive only makes hard-delete ask for one more confirmation, while a
 * false negative would silently break a live page.
 */
function referencesAsset(
   value: string | null,
   needles: readonly string[]
): boolean {
   if (!value?.includes(UPLOAD_FOLDER)) return false
   let decoded: unknown = value
   try {
      decoded = JSON.parse(value) as unknown
   } catch {
      // Plain markdown/HTML text containing an image URL.
   }
   const haystacks = collectStrings(decoded)
   return needles.some((needle) =>
      haystacks.some((entry) => entry.includes(needle))
   )
}

interface UsageIndex {
   result: Map<string, MediaUsage[]>
   /** Normalized URL -> asset ids (exact-field references). */
   idsByUrl: Map<string, string[]>
   /** Asset id -> substrings that prove a free-form reference. */
   needlesById: Map<string, string[]>
}

function createUsageIndex(assets: readonly MediaUsageAsset[]): UsageIndex {
   const result = new Map<string, MediaUsage[]>(
      assets.map((asset) => [asset.id, []])
   )
   const idsByUrl = new Map<string, string[]>()
   const needlesById = new Map<string, string[]>()
   for (const asset of assets) {
      const normalized = normalizeUrl(asset.url)
      idsByUrl.set(normalized, [...(idsByUrl.get(normalized) ?? []), asset.id])
      needlesById.set(asset.id, [normalized, asset.pathname])
   }
   return { result, idsByUrl, needlesById }
}

/**
 * Every table/field that can hold a media URL, in one parallel batch.
 * Direct URL fields match exactly; free-form text (product description,
 * blog body, content settings) is pre-filtered by the upload-folder marker
 * so only rows that could reference an uploaded file are read.
 */
async function loadUsageRows(urls: string[]) {
   return Promise.all([
      prisma.product.findMany({
         where: {
            OR: [
               { images: { hasSome: urls } },
               { videoUrl: { in: urls } },
               { description: { contains: UPLOAD_FOLDER } },
            ],
         },
         select: {
            id: true,
            title: true,
            images: true,
            videoUrl: true,
            description: true,
         },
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
      prisma.story.findMany({
         where: { image: { in: urls } },
         select: { id: true, caption: true, image: true },
      }),
      prisma.blog.findMany({
         where: {
            OR: [
               { image: { in: urls } },
               { content: { contains: UPLOAD_FOLDER } },
            ],
         },
         select: { slug: true, title: true, image: true, content: true },
      }),
      prisma.author.findMany({
         where: { avatar: { in: urls } },
         select: { id: true, name: true, email: true, avatar: true },
      }),
      prisma.owner.findMany({
         where: { avatar: { in: urls } },
         select: { id: true, name: true, email: true, avatar: true },
      }),
      prisma.file.findMany({
         where: { url: { in: urls } },
         select: {
            id: true,
            userId: true,
            url: true,
            user: { select: { name: true, email: true } },
         },
      }),
      prisma.appSetting.findMany({
         where: { value: { contains: UPLOAD_FOLDER } },
         select: { key: true, label: true, value: true },
      }),
   ])
}

type UsageRows = Awaited<ReturnType<typeof loadUsageRows>>

function appendExact(index: UsageIndex, url: string | null, usage: MediaUsage) {
   if (!url) return
   for (const id of index.idsByUrl.get(normalizeUrl(url)) ?? []) {
      index.result.get(id)?.push(usage)
   }
}

function appendFreeForm(
   index: UsageIndex,
   value: string | null,
   usage: MediaUsage
) {
   if (!value) return
   for (const [id, needles] of index.needlesById) {
      if (referencesAsset(value, needles)) index.result.get(id)?.push(usage)
   }
}

function appendUsageRows(index: UsageIndex, rows: UsageRows) {
   const [
      products,
      variants,
      categories,
      brands,
      banners,
      stories,
      blogs,
      authors,
      owners,
      files,
      settings,
   ] = rows

   for (const row of products) {
      const usage: MediaUsage = {
         kind: 'product',
         id: row.id,
         label: row.title,
         href: `/admin/products/${encodeURIComponent(row.id)}`,
      }
      for (const image of row.images) appendExact(index, image, usage)
      appendExact(index, row.videoUrl, usage)
      appendFreeForm(index, row.description, usage)
   }
   for (const row of variants) {
      appendExact(index, row.image, {
         kind: 'variant',
         id: row.id,
         label: row.product.title,
         href: `/admin/products/${encodeURIComponent(row.productId)}`,
      })
   }
   for (const row of categories) {
      appendExact(index, row.image, {
         kind: 'category',
         id: row.id,
         label: row.title,
         href: `/admin/categories/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of brands) {
      appendExact(index, row.logo, {
         kind: 'brand',
         id: row.id,
         label: row.title,
         href: `/admin/brands/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of banners) {
      const usage: MediaUsage = {
         kind: 'banner',
         id: row.id,
         label: row.label,
         href: `/admin/banners/${encodeURIComponent(row.id)}`,
      }
      appendExact(index, row.image, usage)
      appendExact(index, row.mobileImage, usage)
   }
   for (const row of stories) {
      appendExact(index, row.image, {
         kind: 'story',
         id: row.id,
         label: row.caption,
         href: `/admin/stories/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of blogs) {
      const usage: MediaUsage = {
         kind: 'blog',
         id: row.slug,
         label: row.title,
         href: `/admin/blogs/${encodeURIComponent(row.slug)}`,
      }
      appendExact(index, row.image, usage)
      appendFreeForm(index, row.content, usage)
   }
   for (const row of authors) {
      appendExact(index, row.avatar, {
         kind: 'author',
         id: row.id,
         label: row.name ?? row.email,
         href: '/admin/blogs',
      })
   }
   for (const row of owners) {
      appendExact(index, row.avatar, {
         kind: 'owner',
         id: row.id,
         label: row.name ?? row.email,
         href: `/admin/users/owners/${encodeURIComponent(row.id)}`,
      })
   }
   for (const row of files) {
      appendExact(index, row.url, {
         kind: 'file',
         id: row.id,
         label: row.user.name ?? row.user.email ?? row.userId,
         href: `/admin/users/${encodeURIComponent(row.userId)}`,
      })
   }
   for (const row of settings) {
      appendFreeForm(index, row.value, {
         kind: 'content',
         id: row.key,
         label: row.label ?? row.key,
         href: '/admin/settings/content',
      })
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
   const index = createUsageIndex(assets)
   if (assets.length === 0) return index.result

   const urls = [...new Set(assets.map(({ url }) => url))]
   appendUsageRows(index, await loadUsageRows(urls))
   return deduplicateUsage(index.result)
}

export async function findMediaUsage(
   asset: MediaUsageAsset
): Promise<MediaUsage[]> {
   const usageById = await findMediaUsageForAssets([asset])
   return usageById.get(asset.id) ?? []
}

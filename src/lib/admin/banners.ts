import type { Prisma } from '@/generated/prisma/client'

const PERCENT_SCALE = 100
const ACTIVE = 'active' as const
const INACTIVE = 'inactive' as const
const INSENSITIVE = 'insensitive' as const

export const BANNERS_PAGE_SIZE = 12
export interface BannerSearchParams {
   q?: string
   status?: string
   category?: string
   page?: string
}

export function parseBannerQuery(params: BannerSearchParams) {
   const page = Number(params.page)
   return {
      q: params.q?.trim().slice(0, PERCENT_SCALE) || undefined,
      status:
         params.status === ACTIVE || params.status === INACTIVE
            ? params.status
            : undefined,
      category: params.category?.trim() || undefined,
      page: Number.isSafeInteger(page) && page > 0 ? page : 1,
   }
}

export function buildBannerWhere(
   query: ReturnType<typeof parseBannerQuery>
): Prisma.BannerWhereInput {
   const where: Prisma.BannerWhereInput = {}
   if (query.q) where.label = { contains: query.q, mode: INSENSITIVE }
   if (query.status) where.isActive = query.status === ACTIVE
   if (query.category) where.categories = { some: { id: query.category } }
   return where
}

export function bannersPageUrl(params: BannerSearchParams, page: number) {
   const search = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) search.set(key, value)
   }
   const formatAdminBannersSearchToString = () => {
      const formatted = `/admin/banners?${search.toString()}` as const
      return formatted
   }
   return formatAdminBannersSearchToString()
}

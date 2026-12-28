import type { Prisma } from '@/generated/prisma/client'
import { parsePageParam } from '@/lib/admin/list-query'
import { bannerLiveWhere } from '@/lib/banners'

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
   const page = parsePageParam(params.page)
   return {
      q: params.q?.trim().slice(0, PERCENT_SCALE) || undefined,
      status:
         params.status === ACTIVE || params.status === INACTIVE
            ? params.status
            : undefined,
      category: params.category?.trim() || undefined,
      page,
   }
}

export function buildBannerWhere(
   query: ReturnType<typeof parseBannerQuery>,
   now: Date = new Date()
): Prisma.BannerWhereInput {
   const where: Prisma.BannerWhereInput = {}
   if (query.q) where.label = { contains: query.q, mode: INSENSITIVE }
   /* «فعال» in the panel must mean what the storefront shows: switched on
      AND inside the display window. A scheduled or ended banner counted as
      active here while no customer could see it. «غیرفعال» is the exact
      complement, so the two filters partition the list. */
   if (query.status === ACTIVE) Object.assign(where, bannerLiveWhere(now))
   if (query.status === INACTIVE) where.NOT = bannerLiveWhere(now)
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

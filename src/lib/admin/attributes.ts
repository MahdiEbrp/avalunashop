import type { Prisma } from '@/generated/prisma/client'
import { parsePageParam } from '@/lib/admin/list-query'

const PERCENT_SCALE = 100
const ALL_STATUS_STATUSES_HAS_STA = 'all' as const
const ORDER = 'order' as const
const INSENSITIVE = 'insensitive' as const
const ACTIVE = 'active' as const
const ARCHIVED = 'archived' as const
const REQUIRED = 'required' as const
const NAME = 'name' as const
const SORT_ASCENDING = 'asc' as const
const USAGE = 'usage' as const
const SORT_DESCENDING = 'desc' as const
const Q_IF_MERGED_Q_PARAMS_SET = 'q' as const
const TYPE = 'type' as const
const GROUP = 'group' as const
const STATUS = 'status' as const
const SORT = 'sort' as const
const PAGE = 'page' as const
const ADMIN_ATTRIBUTES = '/admin/attributes' as const
const COLOR_2 = 'COLOR' as const
const NUMBER_2 = 'NUMBER' as const
const NUMBER_VALUE_KEY = 'valueNumber' as const
const BOOLEAN_2 = 'BOOLEAN' as const
const BOOLEAN_VALUE_KEY = 'valueBoolean' as const
const DATE_2 = 'DATE' as const
const DATE_VALUE_KEY = 'valueDate' as const
const SINGLE_SELECT_2 = 'SINGLE_SELECT' as const
const MULTI_SELECT_2 = 'MULTI_SELECT' as const
const OPTION_ID = 'optionId' as const
const TEXT_VALUE_KEY = 'valueText' as const

/**
 * Shared query contract for the admin attributes list (`/admin/attributes`).
 *
 * Supported params (all optional):
 *   q       name or key contains, case-insensitive
 *   type    one of `AttributeType`
 *   group   an `AttributeGroup.id`, or `none` for attributes in no group
 *   status  'active' | 'archived' | 'required'
 *   sort    'order' (default) | 'name' | 'usage'
 *   page    1-based page number (non-numeric / <1 → 1)
 */

export const ATTRIBUTES_PAGE_SIZE = 15

export interface AttributesSearchParams {
   q?: string
   type?: string
   group?: string
   status?: string
   sort?: string
   page?: string
}

export type AttributeStatusFilter = 'all' | 'active' | 'archived' | 'required'
export type AttributeSort = 'order' | 'name' | 'usage'

export interface AttributesQuery {
   q?: string
   type?: string
   /** A real group id, or the sentinel `none`. */
   group?: string
   status: AttributeStatusFilter
   sort: AttributeSort
   page: number
}

export const ATTRIBUTE_STATUSES: readonly AttributeStatusFilter[] = [
   'all',
   'active',
   'archived',
   'required',
]

export const ATTRIBUTE_SORTS: readonly AttributeSort[] = [
   'order',
   'name',
   'usage',
]

/** Stands in for «no group» in the query string; a bare empty value is lost. */
export const NO_GROUP = 'none'

const SORTS = new Set<string>(ATTRIBUTE_SORTS)
const STATUSES = new Set<string>(ATTRIBUTE_STATUSES)

function trim(value: string | undefined): string | undefined {
   const trimmed = value?.trim()

   return trimmed ? trimmed.slice(0, PERCENT_SCALE) : undefined
}

function parsePage(raw: string | undefined): number {
   return parsePageParam(raw)
}

/**
 * Turn the raw query string into a typed query.
 *
 * Unknown values fall back to the default rather than erroring: a stale
 * bookmark should open the list, not a 400.
 */
export function parseAttributesQuery(
   params: AttributesSearchParams,
   validTypes: readonly string[]
): AttributesQuery {
   const status = params.status?.trim() ?? ''
   const sort = params.sort?.trim() ?? ''
   const type = params.type?.trim() ?? ''
   const group = params.group?.trim() ?? ''

   return {
      q: trim(params.q),
      type: validTypes.includes(type) ? type : undefined,
      group: group === NO_GROUP || group ? group : undefined,
      status: STATUSES.has(status)
         ? (status as AttributeStatusFilter)
         : ALL_STATUS_STATUSES_HAS_STA,
      sort: SORTS.has(sort) ? (sort as AttributeSort) : ORDER,
      page: parsePage(params.page),
   }
}

/**
 * Build the Prisma `where` for the list.
 *
 * The archive filter is `isActive`, not deletion: an attribute with stored
 * values is retired rather than removed, so «بایگانی» is the only way to see
 * what the catalogue still references.
 */
export function buildAttributeWhere(
   query: AttributesQuery
): Prisma.AttributeDefinitionWhereInput {
   const where: Prisma.AttributeDefinitionWhereInput = {}

   if (query.q) {
      /* `mode: 'insensitive'` matters for the Latin key next to Persian
         names; Persian itself has no case. */
      where.OR = [
         { name: { contains: query.q, mode: INSENSITIVE } },
         { key: { contains: query.q, mode: INSENSITIVE } },
      ]
   }

   if (query.type) where.type = query.type as never

   if (query.group === NO_GROUP) {
      where.groupId = null
   } else if (query.group) {
      where.groupId = query.group
   }

   if (query.status === ACTIVE) where.isActive = true
   if (query.status === ARCHIVED) where.isActive = false
   if (query.status === REQUIRED) where.isRequired = true

   return where
}

export function getAttributeOrderBy(
   sort: AttributeSort
): Prisma.AttributeDefinitionOrderByWithRelationInput[] {
   switch (sort) {
      case NAME: {
         return [{ name: SORT_ASCENDING }, { id: SORT_ASCENDING }]
      }
      case USAGE: {
         /* Most-used first; the tie-break keeps paging stable. */
         return [
            { values: { _count: SORT_DESCENDING } },
            { name: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ]
      }
      default: {
         /* `sortOrder` is on the group, so within the list the stable order is
            the group's, then the attribute's own name. */
         return [
            { groupId: SORT_ASCENDING },
            { name: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ]
      }
   }
}

export function hasActiveAttributeFilters(query: AttributesQuery): boolean {
   return Boolean(
      query.q ||
      query.type ||
      query.group ||
      query.status !== ALL_STATUS_STATUSES_HAS_STA ||
      query.sort !== ORDER
   )
}

/** Current filters as a query string, for paging links. */
export function buildAttributesPageUrl(
   query: AttributesQuery,
   overrides: Partial<AttributesQuery> = {}
): string {
   const merged = { ...query, ...overrides }
   const params = new URLSearchParams()

   if (merged.q) params.set(Q_IF_MERGED_Q_PARAMS_SET, merged.q)
   if (merged.type) params.set(TYPE, merged.type)
   if (merged.group) params.set(GROUP, merged.group)
   if (merged.status && merged.status !== ALL_STATUS_STATUSES_HAS_STA) {
      params.set(STATUS, merged.status)
   }
   if (merged.sort && merged.sort !== ORDER) params.set(SORT, merged.sort)
   if (merged.page && merged.page > 1) params.set(PAGE, String(merged.page))

   const search = params.toString()

   const formatAdminAttributesSearch = () => {
      const formatted = `/admin/attributes?${search}` as const
      return formatted
   }
   return search ? formatAdminAttributesSearch() : ADMIN_ATTRIBUTES
}

/**
 * Why a type change is refused once values exist.
 *
 * Stored values are typed columns — `valueNumber`, `valueText`, … — so a
 * TEXT attribute that becomes NUMBER leaves its rows in a column the new type
 * never reads. Retiring and re-creating is honest; silently reinterpreting
 * data is not. Returns the amount that blocks the change, or `0`.
 */
export function typeChangeBlocker(
   currentType: string,
   nextType: string,
   storedValueCount: number
): number {
   if (currentType === nextType) return 0

   return Math.max(storedValueCount, 0)
}

/** Types that own a fixed list of options, and therefore need the option editor. */
const OPTION_TYPES = new Set(['SINGLE_SELECT', 'MULTI_SELECT', 'COLOR'])

export function hasOptions(type: string): boolean {
   return OPTION_TYPES.has(type)
}

/** Types whose options may carry a colour. */
export function supportsOptionColor(type: string): boolean {
   return type === COLOR_2
}

/**
 * Which value column a type stores its data in.
 *
 * The option editor and the product wizard both need this to know whether a
 * stored value is a reference to an option or a literal.
 */
export function valueColumnFor(type: string): string {
   switch (type) {
      case NUMBER_2: {
         return NUMBER_VALUE_KEY
      }
      case BOOLEAN_2: {
         return BOOLEAN_VALUE_KEY
      }
      case DATE_2: {
         return DATE_VALUE_KEY
      }
      case SINGLE_SELECT_2:
      case MULTI_SELECT_2:
      case COLOR_2: {
         return OPTION_ID
      }
      default: {
         return TEXT_VALUE_KEY
      }
   }
}

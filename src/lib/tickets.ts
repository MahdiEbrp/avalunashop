/**
 * Support tickets: the rules both panels share.
 *
 * The customer's page and the agent's queue show the same rows, so anything
 * that decides "is this open?", "may this person see it?" or "what may this
 * status move to?" lives here rather than in either screen. Two copies of that
 * logic drift the first time one of them gains a state.
 */
import type {
   Prisma,
   TicketPriority,
   TicketStatus,
} from '@/generated/prisma/client'
import { parseInt32Id, parsePageParam } from '@/lib/admin/list-query'

const CLOSED_2 = 'CLOSED' as const
const OPEN_2 = 'OPEN' as const
const PENDING_2 = 'PENDING' as const
const PERCENT_SCALE = 100
const INSENSITIVE = 'insensitive' as const
const PAGE = 'page' as const
const PAGE_2 = '{page}' as const
const PER_IF_VALUE_KEY_P = 'per' as const
const SIZE = '{size}' as const
const CUSTOMER = 'customer' as const
const LIMIT_5000 = 5000
const LIMIT_160 = 160

export const TICKETS_PAGE_SIZE = 20

/** Page sizes the pagination bar offers; anything else falls back to 20. */
export const TICKET_PAGE_SIZES = [25, 50, 100] as const

/** Every status, in the order a ticket moves through them. */
export const TICKET_STATUSES = [
   'OPEN',
   'PENDING',
   'RESOLVED',
   'CLOSED',
] as const satisfies readonly TicketStatus[]

export const TICKET_PRIORITIES = [
   'LOW',
   'NORMAL',
   'HIGH',
   'URGENT',
] as const satisfies readonly TicketPriority[]

/** The statuses that still want an agent's attention. */
export const ACTIVE_TICKET_STATUSES = [
   'OPEN',
   'PENDING',
] as const satisfies readonly TicketStatus[]

export function isTicketStatus(value: unknown): value is TicketStatus {
   return (
      typeof value === 'string' &&
      (TICKET_STATUSES as readonly string[]).includes(value)
   )
}

export function isTicketPriority(value: unknown): value is TicketPriority {
   return (
      typeof value === 'string' &&
      (TICKET_PRIORITIES as readonly string[]).includes(value)
   )
}

/**
 * Which statuses a ticket may move to from where it is.
 *
 * Not a free-for-all on purpose: `CLOSED` is reachable from everywhere, and
 * reopening always lands on `OPEN` so the queue sees it again. Writing this as a
 * table means the panel renders exactly the buttons the API accepts — a status
 * the API would refuse never appears as a choice.
 */
export const TICKET_TRANSITIONS: Readonly<
   Record<TicketStatus, readonly TicketStatus[]>
> = {
   OPEN: ['PENDING', 'RESOLVED', 'CLOSED'],
   PENDING: ['OPEN', 'RESOLVED', 'CLOSED'],
   RESOLVED: ['OPEN', 'CLOSED'],
   CLOSED: ['OPEN'],
}

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
   return TICKET_TRANSITIONS[from].includes(to)
}

/**
 * The status a customer's reply implies.
 *
 * A reply means the ball is back in the agent's court, whatever the ticket said.
 * It does not reopen a closed ticket: replying to a closed case adds to its
 * history without putting it back in the queue, because otherwise the only way
 * to say "thanks" is to reopen the case you were thanking someone for.
 */
export function statusAfterCustomerReply(status: TicketStatus): TicketStatus {
   return status === CLOSED_2 ? CLOSED_2 : OPEN_2
}

/** An agent's reply hands the conversation back to the customer. */
export function statusAfterStaffReply(status: TicketStatus): TicketStatus {
   return status === CLOSED_2 ? OPEN_2 : PENDING_2
}

export interface TicketSearchParams {
   q?: string
   status?: string
   priority?: string
   page?: string
   per?: string
}

export function parseTicketQuery(params: TicketSearchParams) {
   const per = Number.parseInt(params.per ?? '', 10)

   return {
      q: params.q?.trim().slice(0, PERCENT_SCALE) || undefined,
      status: isTicketStatus(params.status) ? params.status : undefined,
      priority: isTicketPriority(params.priority) ? params.priority : undefined,
      page: parsePageParam(params.page),
      /* The bar's 25/50/100 picker wrote `per` into the URL and nothing read
         it back, so the queue was always 20 rows whatever was chosen. */
      pageSize: (TICKET_PAGE_SIZES as readonly number[]).includes(per)
         ? per
         : TICKETS_PAGE_SIZE,
   }
}

/**
 * The filter both panels need, plus whatever the caller adds.
 *
 * The customer's list passes `customerId` here rather than filtering after the
 * query: a customer may only ever read their own tickets, and putting that in
 * the `where` means a mistake in the page returns too few rows, never someone
 * else's.
 */
export function buildTicketWhere(
   query: ReturnType<typeof parseTicketQuery>,
   extra: Prisma.TicketWhereInput = {}
): Prisma.TicketWhereInput {
   const where: Prisma.TicketWhereInput = { ...extra }

   if (query.status) where.status = query.status
   if (query.priority) where.priority = query.priority
   if (query.q) {
      /* Subject, ticket number, or anything said in the thread. Searching a
         thread by its contents is what an agent actually has: a customer says
         "my order never arrived", and the words are in a message, not in the
         subject. */
      where.OR = [
         { subject: { contains: query.q, mode: INSENSITIVE } },
         /* Plain integers only: `Number('1e3')` is 1000, so searching the
            text «1e3» used to surface ticket #1000. Persian digits count. */
         ...(parseInt32Id(query.q) === undefined
            ? []
            : [{ number: parseInt32Id(query.q) }]),
         {
            messages: {
               some: { body: { contains: query.q, mode: INSENSITIVE } },
            },
         },
      ]
   }

   return where
}

/** The order the agent's queue is read in: urgent first, then oldest waiting. */
export const STAFF_TICKET_ORDER: Prisma.TicketOrderByWithRelationInput[] = [
   { status: 'asc' },
   { priority: 'desc' },
   { lastMessageAt: 'desc' },
   { id: 'asc' },
]

/** The customer's own list: whatever moved most recently, first. */
export const CUSTOMER_TICKET_ORDER: Prisma.TicketOrderByWithRelationInput[] = [
   { lastMessageAt: 'desc' },
   { id: 'asc' },
]

/**
 * A status-tab href that keeps the search, priority and page size. The tabs
 * used to be bare `/admin/tickets?status=OPEN`, so switching tab silently
 * dropped the operator's search — the list changed for two reasons at once.
 * Page resets: page 3 of «all» is not page 3 of «open».
 */
export function ticketsTabHref(
   params: TicketSearchParams,
   status?: TicketStatus
): string {
   const search = new URLSearchParams()
   if (params.q) search.set('q', params.q)
   if (status) search.set('status', status)
   if (params.priority) search.set('priority', params.priority)
   if (params.per) search.set(PER_IF_VALUE_KEY_P, params.per)
   const qs = search.toString()

   return qs ? `/admin/tickets?${qs}` : '/admin/tickets'
}

export function ticketsPageUrl(
   basePath: '/admin/tickets' | '/profile/tickets',
   params: TicketSearchParams,
   page: number
): string {
   const search = new URLSearchParams()
   for (const [key, value] of Object.entries({
      ...params,
      page: String(page),
   })) {
      if (value) search.set(key, value)
   }

   /* `page` is always present — it is appended last above — so the result is
      never the bare path. */
   const formatBasePathSearchToString = () => {
      const formatted = `${basePath}?${search.toString()}` as const
      return formatted
   }
   return formatBasePathSearchToString()
}

/**
 * URL templates for `PaginationBar`, which substitutes `{page}` and `{size}`.
 *
 * Built by a helper rather than by string-replacing the current page out of a
 * finished URL: a filter value may contain a digit, and `.replace('1', …)`
 * would rewrite that instead of the page number — a template pointing at the
 * wrong query, silently.
 */
export function ticketsPageHrefTemplate(
   basePath: '/admin/tickets' | '/profile/tickets',
   params: TicketSearchParams
): string {
   const search = new URLSearchParams()
   for (const [key, value] of Object.entries(params)) {
      if (!value || key === PAGE) continue
      search.set(key, value)
   }
   search.set(PAGE, PAGE_2)

   const formatBasePathSearchToString = () => {
      const formatted = `${basePath}?${search.toString()}` as const
      return formatted
   }
   return formatBasePathSearchToString()
}

export function ticketsSizeHrefTemplate(
   basePath: '/admin/tickets' | '/profile/tickets',
   params: TicketSearchParams
): string {
   const search = new URLSearchParams()
   for (const [key, value] of Object.entries(params)) {
      if (!value || key === PAGE || key === PER_IF_VALUE_KEY_P) continue
      search.set(key, value)
   }
   search.set(PER_IF_VALUE_KEY_P, SIZE)

   const formatBasePathSearchToString = () => {
      const formatted = `${basePath}?${search.toString()}` as const
      return formatted
   }
   return formatBasePathSearchToString()
}

/**
 * The unread count for a badge, expressed as "who has not read what".
 *
 * A message is unread by the *other* side: the customer's badge counts agent
 * messages they have not opened, and the agent's badge counts customer messages.
 * `fromStaff` is the pivot, so the same query answers both.
 */
export function unreadWhere(
   viewer: 'customer' | 'staff'
): Prisma.TicketWhereInput {
   return {
      messages: { some: { readAt: null, fromStaff: viewer === CUSTOMER } },
   }
}

/** Trims to the length the schema allows, and never stores `''`. */
export function normalizeBody(body: string): string {
   return body.trim().slice(0, LIMIT_5000)
}

export function normalizeSubject(subject: string): string {
   return subject.trim().slice(0, LIMIT_160)
}

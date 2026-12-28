import {
   ACTIVE_TICKET_STATUSES,
   CUSTOMER_TICKET_ORDER,
   STAFF_TICKET_ORDER,
   TICKETS_PAGE_SIZE,
   TICKET_PRIORITIES,
   TICKET_STATUSES,
   TICKET_TRANSITIONS,
   buildTicketWhere,
   canTransition,
   isTicketPriority,
   isTicketStatus,
   normalizeBody,
   normalizeSubject,
   parseTicketQuery,
   statusAfterCustomerReply,
   statusAfterStaffReply,
   ticketsPageHrefTemplate,
   ticketsPageUrl,
   ticketsSizeHrefTemplate,
   ticketsTabHref,
   unreadWhere,
} from '@/lib/tickets'

describe('the ticket vocabulary', () => {
   it('lists every status and priority once', () => {
      expect(TICKET_STATUSES).toEqual(['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'])
      expect(TICKET_PRIORITIES).toEqual(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
      expect(ACTIVE_TICKET_STATUSES).toEqual(['OPEN', 'PENDING'])
      expect(TICKETS_PAGE_SIZE).toBe(20)
   })

   it('narrows only the four known statuses and priorities', () => {
      expect(isTicketStatus('OPEN')).toBe(true)
      expect(isTicketStatus('open')).toBe(false)
      expect(isTicketStatus('')).toBe(false)
      expect(isTicketStatus(3)).toBe(false)

      expect(isTicketPriority('URGENT')).toBe(true)
      expect(isTicketPriority('urgent')).toBe(false)
      expect(isTicketPriority(null)).toBe(false)
      expect(isTicketPriority({})).toBe(false)
   })
})

describe('the transition table', () => {
   it('lets a closed ticket only be reopened', () => {
      expect(TICKET_TRANSITIONS.CLOSED).toEqual(['OPEN'])
      expect(canTransition('CLOSED', 'OPEN')).toBe(true)
      expect(canTransition('CLOSED', 'RESOLVED')).toBe(false)
      expect(canTransition('CLOSED', 'PENDING')).toBe(false)
      expect(canTransition('CLOSED', 'CLOSED')).toBe(false)
   })

   it('agrees with itself in both directions for every pair', () => {
      for (const from of TICKET_STATUSES) {
         for (const to of TICKET_STATUSES) {
            expect(canTransition(from, to)).toBe(
               TICKET_TRANSITIONS[from].includes(to)
            )
         }
      }
   })
})

describe('status implied by a reply', () => {
   it('sends the customer’s reply back to the agent', () => {
      expect(statusAfterCustomerReply('OPEN')).toBe('OPEN')
      expect(statusAfterCustomerReply('PENDING')).toBe('OPEN')
      expect(statusAfterCustomerReply('RESOLVED')).toBe('OPEN')
   })

   it('does not reopen a closed ticket when the customer thanks you', () => {
      expect(statusAfterCustomerReply('CLOSED')).toBe('CLOSED')
   })

   it('hands the conversation back to the customer after a staff reply', () => {
      expect(statusAfterStaffReply('OPEN')).toBe('PENDING')
      expect(statusAfterStaffReply('PENDING')).toBe('PENDING')
      expect(statusAfterStaffReply('RESOLVED')).toBe('PENDING')
   })

   it('reopens a closed ticket when staff answers it', () => {
      expect(statusAfterStaffReply('CLOSED')).toBe('OPEN')
   })
})

describe('parseTicketQuery', () => {
   const empty = {
      q: undefined,
      status: undefined,
      priority: undefined,
      page: 1,
      pageSize: 20,
   }

   it('drops everything it cannot trust', () => {
      expect(
         parseTicketQuery({
            q: '',
            status: 'NOPE',
            priority: 'HIGHEST',
            page: '-3',
         })
      ).toEqual({ ...empty, page: 1 })
   })

   it('keeps the values that are known', () => {
      expect(
         parseTicketQuery({ status: 'PENDING', priority: 'URGENT', page: '3' })
      ).toEqual({
         q: undefined,
         status: 'PENDING',
         priority: 'URGENT',
         page: 3,
         pageSize: 20,
      })
   })

   it('trims and truncates the search term', () => {
      expect(parseTicketQuery({ q: '  ارسال ' }).q).toBe('ارسال')
      expect(parseTicketQuery({ q: 'a'.repeat(200) }).q).toHaveLength(100)
   })

   it('rejects pages that are not positive safe integers', () => {
      expect(parseTicketQuery({ page: '0' }).page).toBe(1)
      expect(parseTicketQuery({ page: '1.5' }).page).toBe(1)
      expect(parseTicketQuery({ page: 'abc' }).page).toBe(1)
      expect(parseTicketQuery({ page: '9007199254740993' }).page).toBe(1)
   })
})

describe('buildTicketWhere', () => {
   const query = parseTicketQuery({})

   it('returns an empty filter when nothing is asked', () => {
      expect(buildTicketWhere(query)).toEqual({})
   })

   it('keeps whatever the caller added, which is how ownership is enforced', () => {
      const where = buildTicketWhere(query, { customerId: 'user-1' })
      expect(where).toEqual({ customerId: 'user-1' })
   })

   it('filters by status and priority', () => {
      const where = buildTicketWhere({
         q: undefined,
         status: 'OPEN',
         priority: 'HIGH',
         page: 1,
         pageSize: 20,
      })

      expect(where.status).toBe('OPEN')
      expect(where.priority).toBe('HIGH')
   })

   it('searches subject, thread and a numeric ticket number', () => {
      const where = buildTicketWhere({
         q: '42',
         status: undefined,
         priority: undefined,
         page: 1,
         pageSize: 20,
      })

      expect(where.OR).toEqual([
         { subject: { contains: '42', mode: 'insensitive' } },
         { number: 42 },
         {
            messages: {
               some: { body: { contains: '42', mode: 'insensitive' } },
            },
         },
      ])
   })

   it('does not add a number clause for a non-numeric search', () => {
      const where = buildTicketWhere({
         q: 'ارسال',
         status: undefined,
         priority: undefined,
         page: 1,
         pageSize: 20,
      })

      expect(where.OR).toEqual([
         { subject: { contains: 'ارسال', mode: 'insensitive' } },
         {
            messages: {
               some: { body: { contains: 'ارسال', mode: 'insensitive' } },
            },
         },
      ])
   })
})

describe('ordering', () => {
   it('puts the work in front of the backlog for staff', () => {
      expect(STAFF_TICKET_ORDER).toEqual([
         { status: 'asc' },
         { priority: 'desc' },
         { lastMessageAt: 'desc' },
         { id: 'asc' },
      ])
   })

   it('puts the newest reply first for the customer', () => {
      expect(CUSTOMER_TICKET_ORDER).toEqual([
         { lastMessageAt: 'desc' },
         { id: 'asc' },
      ])
   })
})

describe('pagination URLs', () => {
   const params = { q: 'ارسال', status: 'OPEN', priority: 'HIGH', page: '2' }

   it('carries the filters into the next page link', () => {
      const url = ticketsPageUrl('/admin/tickets', params, 3)

      expect(url.startsWith('/admin/tickets?')).toBe(true)
      expect(url).toContain('page=3')
      expect(url).toContain('status=OPEN')
      expect(url).not.toContain('page=2')
   })

   it('always carries the page, even with no filters', () => {
      expect(ticketsPageUrl('/profile/tickets', {}, 1)).toBe(
         '/profile/tickets?page=1'
      )
   })

   it('drops empty values instead of writing them as blank', () => {
      const url = ticketsPageUrl(
         '/admin/tickets',
         { q: '', status: 'OPEN', priority: '', page: '5' },
         1
      )

      expect(url).toBe('/admin/tickets?status=OPEN&page=1')
   })

   it('builds a page template with a literal placeholder', () => {
      const template = ticketsPageHrefTemplate('/admin/tickets', params)

      expect(template).toContain('page=%7Bpage%7D')
      expect(template).toContain('status=OPEN')
      expect(template).not.toContain('page=2')
   })

   it('builds a size template without a page parameter', () => {
      const template = ticketsSizeHrefTemplate('/admin/tickets', params)

      expect(template).toContain('per=%7Bsize%7D')
      expect(template).not.toContain('page')
   })

   it('skips empties and an existing per in the size template', () => {
      const template = ticketsSizeHrefTemplate('/profile/tickets', {
         q: '',
         status: undefined,
         priority: '',
         page: '4',
         per: '50',
      })

      expect(template).toBe('/profile/tickets?per=%7Bsize%7D')
   })
})

describe('unreadWhere', () => {
   it('counts agent messages for the customer', () => {
      expect(unreadWhere('customer')).toEqual({
         messages: { some: { readAt: null, fromStaff: true } },
      })
   })

   it('counts customer messages for staff', () => {
      expect(unreadWhere('staff')).toEqual({
         messages: { some: { readAt: null, fromStaff: false } },
      })
   })
})

describe('normalizing text', () => {
   it('trims the body and caps it at the column size', () => {
      expect(normalizeBody('  سلام  ')).toBe('سلام')
      expect(normalizeBody('x'.repeat(6000))).toHaveLength(5000)
      expect(normalizeBody(' '.repeat(3))).toBe('')
   })

   it('trims the subject and caps it at the column size', () => {
      expect(normalizeSubject('  تأخیر  ')).toBe('تأخیر')
      expect(normalizeSubject('x'.repeat(300))).toHaveLength(160)
   })
})

describe('ticket page size, tab links and numeric search', () => {
   it('honours the per-page picker sizes and defaults otherwise', () => {
      expect(parseTicketQuery({ per: '25' }).pageSize).toBe(25)
      expect(parseTicketQuery({ per: '50' }).pageSize).toBe(50)
      expect(parseTicketQuery({ per: '100' }).pageSize).toBe(100)
      expect(parseTicketQuery({ per: '7' }).pageSize).toBe(20)
      expect(parseTicketQuery({}).pageSize).toBe(20)
   })

   it('keeps search, priority and page size across status tabs', () => {
      const href = ticketsTabHref(
         { q: 'ارسال', priority: 'HIGH', per: '50', page: '3' },
         'OPEN'
      )
      const url = new URL(href, 'http://localhost')

      expect(url.searchParams.get('q')).toBe('ارسال')
      expect(url.searchParams.get('priority')).toBe('HIGH')
      expect(url.searchParams.get('per')).toBe('50')
      expect(url.searchParams.get('status')).toBe('OPEN')
      expect(url.searchParams.get('page')).toBeNull()
      expect(ticketsTabHref({})).toBe('/admin/tickets')
   })

   it('does not turn a text search into a ticket number', () => {
      const where = buildTicketWhere(parseTicketQuery({ q: '1e3' }))

      expect(where.OR).not.toContainEqual({ number: 1000 })
      const persian = buildTicketWhere(parseTicketQuery({ q: '۴۲' }))

      expect(persian.OR).toContainEqual({ number: 42 })
   })
})

export type ContactInquiryStatusFilter = 'OPEN' | 'IN_PROGRESS' | 'CLOSED'

const STATUSES = ['OPEN', 'IN_PROGRESS', 'CLOSED'] as const

/** Shared by the list page and its export so the two never disagree. */
export function parseContactInquiryStatus(params: {
   status?: string
}): ContactInquiryStatusFilter | undefined {
   return STATUSES.includes(params.status as ContactInquiryStatusFilter)
      ? (params.status as ContactInquiryStatusFilter)
      : undefined
}

export function contactInquiryWhere(
   status: ContactInquiryStatusFilter | undefined
) {
   return status ? { status } : {}
}

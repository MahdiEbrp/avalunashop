import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { contactInquirySchema } from '@/lib/contact-inquiry-schema'
import prisma from '@/lib/prisma'
import { clientIp, consume, limitKey, tooManyRequests } from '@/lib/rate-limit'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const DEFAULT_LIMIT_60 = 60
const DEFAULT_LIMIT_60000 = 60_000
const CONTENT_LENGTH_HEADER = 'content-length' as const
const MAX_CONTACT_BODY_BYTES = 64_000
const CODE_CONTACT_TOO_LARGE = 'CONTACT_TOO_LARGE' as const
const CONTRACT_CONTACT_INQUIRY = 'contact-inquiry' as const
const CONTRACT_SUBMISSION = 'submission' as const
const CONTRACT_WEBSITE = 'website' as const
const CODE_INVALID_CONTACT_INQUIRY = 'INVALID_CONTACT_INQUIRY' as const
const CODE_CONTACT_INQUIRY_FAILED = 'CONTACT_INQUIRY_FAILED' as const

const CONTACT_POLICY = {
   limit: 5,
   windowMs: DEFAULT_LIMIT_60 * DEFAULT_LIMIT_60000,
}

async function POSTImpl(req: Request) {
   const contentLength = Number(req.headers.get(CONTENT_LENGTH_HEADER) ?? 0)
   if (Number.isFinite(contentLength) && contentLength > MAX_CONTACT_BODY_BYTES)
      return NextResponse.json(
         { message: CODE_CONTACT_TOO_LARGE },
         { status: 413 }
      )

   const verdict = await consume(
      limitKey(CONTRACT_CONTACT_INQUIRY, clientIp(req), CONTRACT_SUBMISSION),
      CONTACT_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const payload: unknown = await req.json()
      // A filled honeypot is acknowledged without exposing validation behavior.
      if (
         typeof payload === 'object' &&
         payload !== null &&
         CONTRACT_WEBSITE in payload &&
         typeof payload.website === 'string' &&
         payload.website.length > 0
      ) {
         return NextResponse.json({ ok: true }, { status: 201 })
      }
      const input = contactInquirySchema.parse(payload)
      await prisma.contactInquiry.create({
         data: {
            name: input.name,
            email: input.email,
            phone: input.phone,
            subject: input.subject,
            message: input.message,
         },
         select: { id: true },
      })
      return NextResponse.json({ ok: true }, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return NextResponse.json(
            { message: CODE_INVALID_CONTACT_INQUIRY },
            { status: 400 }
         )
      return NextResponse.json(
         { message: CODE_CONTACT_INQUIRY_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)

import { contactInquirySchema } from '@/lib/contact-inquiry-schema'
import prisma from '@/lib/prisma'
import { clientIp, consume, limitKey, tooManyRequests } from '@/lib/rate-limit'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const CONTACT_POLICY = { limit: 5, windowMs: 60 * 60_000 }

export async function POST(req: Request) {
   const contentLength = Number(req.headers.get('content-length') ?? 0)
   if (Number.isFinite(contentLength) && contentLength > 64_000)
      return NextResponse.json(
         { message: 'CONTACT_TOO_LARGE' },
         { status: 413 }
      )

   const verdict = await consume(
      limitKey('contact-inquiry', clientIp(req), 'submission'),
      CONTACT_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const payload: unknown = await req.json()
      // A filled honeypot is acknowledged without exposing validation behavior.
      if (
         typeof payload === 'object' &&
         payload !== null &&
         'website' in payload &&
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
            { message: 'INVALID_CONTACT_INQUIRY' },
            { status: 400 }
         )
      return NextResponse.json(
         { message: 'CONTACT_INQUIRY_FAILED' },
         { status: 500 }
      )
   }
}

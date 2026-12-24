import { sendMail } from '@/lib/mail'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { sendTransactionalSMS } from '@/lib/sms'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'

const PHONE_SUFFIX_START_OFFSET = -4
const ORDER_PAID_BODY = 'orderPaidBody' as const
const REFUND_RECEIVED_BODY = 'refundReceivedBody' as const
const ORDER_SHIPPED_BODY = 'orderShippedBody' as const
const TRACKING_PENDING = 'trackingPending' as const

const PERSIAN_LOCALE = 'fa' as const
const NOTIFICATIONS = 'notifications' as const
const EMAIL = 'email' as const
const EMAIL_AT_SEPARATOR = '@' as const
const REDACTION_MARKER = '***' as const
const LIMIT_4 = 4
const LIMIT_120 = 120
const UNKNOWN_ERROR_2 = 'UNKNOWN_ERROR' as const
const NOT_CONFIGURED_2 = 'NOT_CONFIGURED' as const
const CREDENTIALS_NOT_CONFIGURED_2 = 'CREDENTIALS_NOT_CONFIGURED' as const
const SMS_DELIVERY_FAILED_5 = 'SMS_DELIVERY_FAILED:5' as const
const SMS_DELIVERY_FAILED_4 = 'SMS_DELIVERY_FAILED:4' as const
const MAIL_SMTP = 'MAIL_SMTP_' as const
const INVALID_2 = 'INVALID' as const
const ERROR = 'error' as const
const SMS_CHANNEL_SMS = 'sms' as const
const ORDER_PAID = 'order_paid' as const
const ORDER_NUMBER = 'OrderNumber' as const
const AMOUNT = 'Amount' as const
const BRAND_NAME = 'brandName' as const
const ORDER_PAID_SUBJECT = 'orderPaidSubject' as const
const REFUND_APPROVED_SUBJECT = 'refundApprovedSubject' as const
const REFUND_DENIED_SUBJECT = 'refundDeniedSubject' as const
const REFUND_APPROVED_BODY = 'refundApprovedBody' as const
const REFUND_DENIED_BODY = 'refundDeniedBody' as const
const REFUND_APPROVED = 'refund_approved' as const
const REFUND_DENIED = 'refund_denied' as const
const REFUND_RECEIVED = 'refund_received' as const
const REFUND_RECEIVED_SUBJECT = 'refundReceivedSubject' as const
const ORDER_SHIPPED = 'order_shipped' as const
const ORDER_SHIPPED_SUBJECT = 'orderShippedSubject' as const

/**
 * Delivery of customer notifications, with the failures recorded in a shape a
 * log search can actually use.
 *
 * Before this module every call site did
 * `await sendMail(...).catch(error => console.error('[OTP_EMAIL_DELIVERY]', error))`:
 * a bare error object with no order number, no recipient and no channel, which
 * is unusable once the log has more than a handful of lines. It also meant an
 * order-lifecycle message could never fail in a way anybody noticed.
 *
 * Every attempt therefore emits one structured JSON line:
 *   `{"event":"notification_failed","channel":"sms","template":"order_paid",…}`
 * Point the platform log drain at `notification_failed` and it becomes an alert.
 */

export type NotificationChannel = 'sms' | 'email'

export interface NotificationFailure {
   event: 'notification_failed'
   channel: NotificationChannel
   template: string
   /** Never the OTP itself: a code in a log is a leaked code. */
   recipient: string
   retryable: boolean
   errorCode: string
   at: string
}

export interface NotificationContext {
   /** Correlates the log line with the order / payment it belongs to. */
   orderId?: string
   orderNumber?: number
   userId?: string
}

const faT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: NOTIFICATIONS,
})

/** Anything that must not end up in a log: a code or a full phone number. */
export function redactRecipient(channel: NotificationChannel, value: string) {
   if (channel === EMAIL) {
      const [local, domain] = value.split(EMAIL_AT_SEPARATOR)
      if (!domain) return REDACTION_MARKER
      const visible = local.slice(0, 1)
      const formatVisibleDomain = () => {
         const formatted = `${visible}***@${domain}` as const
         return formatted
      }
      return formatVisibleDomain()
   }

   /* Keep the last four digits: enough for an operator to identify the
      recipient on request, not enough to be a usable phone number. */
   const formatValueSlice_4 = () => {
      const formatted = `***${value.slice(PHONE_SUFFIX_START_OFFSET)}` as const
      return formatted
   }
   return value.length > LIMIT_4 ? formatValueSlice_4() : REDACTION_MARKER
}

function errorCodeOf(error: unknown): string {
   if (error instanceof Error && error.message) {
      /* `SMS_DELIVERY_FAILED:429` style codes are already safe strings. */
      return error.message.slice(0, LIMIT_120)
   }
   return UNKNOWN_ERROR_2
}

/**
 * Network/5xx failures are worth retrying or at least flagging as transient;
 * a missing API key or an unverified SMTP account is a configuration bug that
 * must be escalated, not retried.
 */
function isRetryable(channel: NotificationChannel, error: unknown) {
   const code = errorCodeOf(error)
   if (
      code.includes(NOT_CONFIGURED_2) ||
      code.includes(CREDENTIALS_NOT_CONFIGURED_2)
   ) {
      return false
   }
   /* 5xx from the SMS gateway or SMTP is transient; a 4xx means the request
      itself is wrong (bad template, unverified sender) and a retry cannot fix
      it. */
   if (code.startsWith(SMS_DELIVERY_FAILED_5)) return true
   if (code.startsWith(SMS_DELIVERY_FAILED_4)) return false
   if (channel === EMAIL) {
      return !(code.startsWith(MAIL_SMTP) && code.includes(INVALID_2))
   }

   return true
}

/**
 * Record a failed delivery. Returns the structured entry so a caller (or a
 * test) can assert on it without parsing stdout.
 */
export function reportNotificationFailure(
   channel: NotificationChannel,
   template: string,
   recipient: string,
   error: unknown,
   context: NotificationContext = {}
): NotificationFailure {
   const failure: NotificationFailure = {
      event: 'notification_failed',
      channel,
      template,
      recipient: redactRecipient(channel, recipient),
      retryable: isRetryable(channel, error),
      errorCode: errorCodeOf(error),
      at: new Date().toISOString(),
   }

   console.error(JSON.stringify({ ...failure, ...context, severity: ERROR }))

   return failure
}

/**
 * Send and swallow, but never silently.
 *
 * A notification failure must not roll back the business event that triggered
 * it (the payment is still captured, the order still exists), so the promise
 * always resolves — with the outcome, which the caller may log or ignore.
 */
export async function deliverNotification(input: {
   channel: NotificationChannel
   template: string
   recipient: string
   context?: NotificationContext
   send: () => Promise<unknown>
}): Promise<{ delivered: boolean; failure?: NotificationFailure }> {
   try {
      await input.send()
      return { delivered: true }
   } catch (error) {
      return {
         delivered: false,
         failure: reportNotificationFailure(
            input.channel,
            input.template,
            input.recipient,
            error,
            input.context
         ),
      }
   }
}

/**
 * Persian confirmation for a paid order, over every channel the customer has.
 *
 * Returns both outcomes instead of throwing: the payment is already captured,
 * so a failed SMS or email must be logged and forgotten, never surfaced as a
 * checkout error.
 */
export async function notifyOrderPaid(input: {
   mobile: string | null | undefined
   email: string | null | undefined
   emailVerified?: boolean
   orderNumber: number
   payable: number
   context?: NotificationContext
}) {
   const amount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
      input.payable
   )

   /* Captured in a `const`: TypeScript does not carry the truthiness narrowing of
      `input.mobile` into a closure that runs later, and `send` is exactly that. */
   const mobile = input.mobile

   const sms = mobile
      ? await deliverNotification({
           channel: SMS_CHANNEL_SMS,
           template: ORDER_PAID,
           recipient: mobile,
           context: input.context,
           send: () =>
              sendTransactionalSMS({
                 Mobile: mobile,
                 TemplateId: 100_002,
                 Parameters: [
                    { name: ORDER_NUMBER, value: String(input.orderNumber) },
                    { name: AMOUNT, value: amount },
                 ],
              }),
        })
      : null

   const emailResult = await notifyOrderPaidEmail({
      email: input.email,
      emailVerified: input.emailVerified,
      orderNumber: input.orderNumber,
      amount,
      context: input.context,
   })

   return { sms, email: emailResult }
}

async function notifyOrderPaidEmail(input: {
   email: string | null | undefined
   emailVerified?: boolean
   orderNumber: number
   amount: string
   context?: NotificationContext
}) {
   if (!input.email || input.emailVerified === false) return null

   /* Narrowed for the deferred `send` closure below. */
   const email = input.email

   return deliverNotification({
      channel: EMAIL,
      template: ORDER_PAID,
      recipient: email,
      context: input.context,
      send: () => {
         const formatMulti = () => {
            const formatDivDirRtlStyleFontFamilySansSerifLineHeighLine268 =
               `<div dir="rtl" style="font-family:sans-serif;line-height:1.9">${faT(
                  ORDER_PAID_BODY,
                  {
                     orderNumber: String(input.orderNumber),
                     amount: input.amount,
                  }
               )}</div>` as const
            return formatDivDirRtlStyleFontFamilySansSerifLineHeighLine268
         }
         return sendMail({
            name: faT(BRAND_NAME),
            to: email,
            subject: faT(ORDER_PAID_SUBJECT, {
               orderNumber: String(input.orderNumber),
            }),
            html: formatMulti(),
         })
      },
   })
}

/** Persian email confirming a refund decision, so the customer has it in writing. */
export async function notifyRefundDecision(input: {
   email: string | null | undefined
   orderNumber: number
   amount: number
   approved: boolean
   context?: NotificationContext
}) {
   if (!input.email)
      return { delivered: false as const, skipped: true as const }

   /* Narrowed for the deferred `send` closure below. */
   const email = input.email

   const amount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
      input.amount
   )
   const subject = faT(
      input.approved ? REFUND_APPROVED_SUBJECT : REFUND_DENIED_SUBJECT,
      { orderNumber: String(input.orderNumber) }
   )
   const body = faT(
      input.approved ? REFUND_APPROVED_BODY : REFUND_DENIED_BODY,
      { orderNumber: String(input.orderNumber), amount }
   )

   return deliverNotification({
      channel: EMAIL,
      template: input.approved ? REFUND_APPROVED : REFUND_DENIED,
      recipient: email,
      context: input.context,
      send: () => {
         const formatDivDirRtlStyleFontFamilySansSerifLineHe =
            `<div dir="rtl" style="font-family:sans-serif;line-height:1.9">${body}</div>` as const
         return sendMail({
            name: faT(BRAND_NAME),
            to: email,
            subject,
            html: formatDivDirRtlStyleFontFamilySansSerifLineHe,
         })
      },
   })
}

/** Persian acknowledgement that a refund request was received. */
export async function notifyRefundReceived(input: {
   email: string | null | undefined
   orderNumber: number
   amount: number
   context?: NotificationContext
}) {
   if (!input.email)
      return { delivered: false as const, skipped: true as const }

   /* Narrowed for the deferred `send` closure below. */
   const email = input.email

   const amount = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(
      input.amount
   )

   return deliverNotification({
      channel: EMAIL,
      template: REFUND_RECEIVED,
      recipient: email,
      context: input.context,
      send: () => {
         const formatMulti_2 = () => {
            const formatDivDirRtlStyleFontFamilySansSerifLineHeighLine352 =
               `<div dir="rtl" style="font-family:sans-serif;line-height:1.9">${faT(
                  REFUND_RECEIVED_BODY,
                  { orderNumber: String(input.orderNumber), amount }
               )}</div>` as const
            return formatDivDirRtlStyleFontFamilySansSerifLineHeighLine352
         }
         return sendMail({
            name: faT(BRAND_NAME),
            to: email,
            subject: faT(REFUND_RECEIVED_SUBJECT, {
               orderNumber: String(input.orderNumber),
            }),
            html: formatMulti_2(),
         })
      },
   })
}

/** Persian email for a shipped order, including the tracking number. */
export async function notifyOrderShipped(input: {
   email: string | null | undefined
   orderNumber: number
   trackingNumber: string | null
   context?: NotificationContext
}) {
   if (!input.email)
      return { delivered: false as const, skipped: true as const }

   /* Narrowed for the deferred `send` closure below. */
   const email = input.email

   return deliverNotification({
      channel: EMAIL,
      template: ORDER_SHIPPED,
      recipient: email,
      context: input.context,
      send: () => {
         const formatMulti_3 = () => {
            const formatDivDirRtlStyleFontFamilySansSerifLineHeighLine388 =
               `<div dir="rtl" style="font-family:sans-serif;line-height:1.9">${faT(
                  ORDER_SHIPPED_BODY,
                  {
                     orderNumber: String(input.orderNumber),
                     tracking: input.trackingNumber ?? faT(TRACKING_PENDING),
                  }
               )}</div>` as const
            return formatDivDirRtlStyleFontFamilySansSerifLineHeighLine388
         }
         return sendMail({
            name: faT(BRAND_NAME),
            to: email,
            subject: faT(ORDER_SHIPPED_SUBJECT, {
               orderNumber: String(input.orderNumber),
            }),
            html: formatMulti_3(),
         })
      },
   })
}

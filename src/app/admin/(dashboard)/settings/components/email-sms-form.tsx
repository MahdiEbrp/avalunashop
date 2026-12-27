'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { Button } from '@/components/admin/ui/button'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { Switch } from '@/components/ui/switch'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   CheckCircle2,
   Loader2,
   Mail,
   MessageSquareText,
   PlugZap,
   Save,
   XCircle,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

const API = '/api/admin/settings/email-sms' as const
const JSON_CONTENT_TYPE = 'application/json' as const

/* Borderless token field, the house style: a muted surface that deepens on
   focus instead of a border or a focus ring. */
const FIELD =
   'h-11 w-full min-w-0 rounded-xl border-0 bg-muted px-3 text-sm shadow-none focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0'
const LTR_FIELD = `${FIELD} text-left`

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

type SecretSource = 'database' | 'environment' | 'missing'
type Channel = 'email' | 'sms'
type Busy = 'save' | 'test' | 'send' | null

interface EmailState {
   host: string
   port: string
   secure: boolean
   user: string
   password: string
   fromName: string
   fromAddress: string
   passwordConfigured: boolean
   passwordSource: SecretSource
}

interface SmsState {
   provider: 'sms.ir'
   sender: string
   apiKey: string
   apiKeyConfigured: boolean
   apiKeySource: SecretSource
}

interface ConfigView {
   email: Omit<EmailState, 'port' | 'password'> & { port: number | null }
   sms: Omit<SmsState, 'apiKey'>
}

interface ActionResult {
   ok: boolean
   error: string | null
   credit?: number | null
}

const EMPTY_EMAIL: EmailState = {
   host: '',
   port: '',
   secure: true,
   user: '',
   password: '',
   fromName: '',
   fromAddress: '',
   passwordConfigured: false,
   passwordSource: 'missing',
}

const EMPTY_SMS: SmsState = {
   provider: 'sms.ir',
   sender: '',
   apiKey: '',
   apiKeyConfigured: false,
   apiKeySource: 'missing',
}

function emailFromView(view: ConfigView['email']): EmailState {
   return {
      ...view,
      port: view.port === null ? '' : String(view.port),
      password: '',
   }
}

function smsFromView(view: ConfigView['sms']): SmsState {
   return { ...view, apiKey: '' }
}

/**
 * What a passed test was passed *for*. Any edit to the configuration —
 * including typing a different secret — changes the fingerprint and locks
 * «ارسال پیام» again until the test passes for the new values.
 */
function emailFingerprint(state: EmailState): string {
   return JSON.stringify([
      state.host.trim(),
      state.port.trim(),
      state.secure,
      state.user.trim(),
      state.password ? `typed:${state.password}` : state.passwordConfigured,
      state.fromName.trim(),
      state.fromAddress.trim(),
   ])
}

function smsFingerprint(state: SmsState): string {
   return JSON.stringify([
      state.provider,
      state.sender.trim(),
      state.apiKey ? `typed:${state.apiKey}` : state.apiKeyConfigured,
   ])
}

function emailPayload(state: EmailState) {
   const port = Number.parseInt(state.port, 10)
   return {
      host: state.host.trim(),
      port: Number.isInteger(port) && port > 0 ? port : null,
      secure: state.secure,
      user: state.user.trim(),
      ...(state.password ? { password: state.password } : {}),
      fromName: state.fromName.trim(),
      fromAddress: state.fromAddress.trim(),
   }
}

function smsPayload(state: SmsState) {
   return {
      provider: state.provider,
      sender: state.sender.trim(),
      ...(state.apiKey.trim() ? { apiKey: state.apiKey.trim() } : {}),
   }
}

const PHONE_PATTERN = /^09\d{9}$/

/** Client-side shape check only; the API validates for real. */
function isEmailLike(value: string): boolean {
   const parts = value.trim().split('@')
   if (parts.length !== 2 || !parts[0] || /\s/.test(value)) return false
   const domain = parts[1]
   return (
      domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.')
   )
}

async function postAction(body: unknown): Promise<ActionResult> {
   const response = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': JSON_CONTENT_TYPE },
      body: JSON.stringify(body),
   })
   return (await response.json()) as ActionResult
}

export function EmailSmsForm() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminEmailSms)
   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)

   const [ready, setReady] = useState(false)
   const [loadError, setLoadError] = useState('')
   const [email, setEmail] = useState<EmailState>(EMPTY_EMAIL)
   const [sms, setSms] = useState<SmsState>(EMPTY_SMS)
   const [savedEmail, setSavedEmail] = useState('')
   const [savedSms, setSavedSms] = useState('')
   const [emailTestedFor, setEmailTestedFor] = useState<string | null>(null)
   const [smsTestedFor, setSmsTestedFor] = useState<string | null>(null)
   const [busy, setBusy] = useState<Record<Channel, Busy>>({
      email: null,
      sms: null,
   })
   const [notice, setNotice] = useState<Record<Channel, string>>({
      email: '',
      sms: '',
   })
   const [failed, setFailed] = useState<Record<Channel, boolean>>({
      email: false,
      sms: false,
   })
   const [credit, setCredit] = useState<number | null>(null)
   const [message, setMessage] = useState<
      Record<
         Channel,
         {
            to: string
            subject: string
            body: string
         }
      >
   >({
      email: { to: '', subject: '', body: '' },
      sms: { to: '', subject: '', body: '' },
   })

   useEffect(() => {
      const controller = new AbortController()
      fetch(API, { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error('load')
            const view = (await response.json()) as ConfigView
            const nextEmail = emailFromView(view.email)
            const nextSms = smsFromView(view.sms)
            setEmail(nextEmail)
            setSms(nextSms)
            setSavedEmail(emailFingerprint(nextEmail))
            setSavedSms(smsFingerprint(nextSms))
            setReady(true)
         })
         .catch(() => {
            if (!controller.signal.aborted) setLoadError(t('loadFailed'))
         })
      return () => {
         controller.abort()
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is stable per locale; the load runs once.
   }, [])

   const dirty =
      ready &&
      (emailFingerprint(email) !== savedEmail ||
         smsFingerprint(sms) !== savedSms)
   useUnsavedChangesGuard(dirty, settingsT('leaveWithoutSavingConfirm'))

   const emailTestPassed =
      emailTestedFor !== null && emailTestedFor === emailFingerprint(email)
   const smsTestPassed =
      smsTestedFor !== null && smsTestedFor === smsFingerprint(sms)

   const errorText = (code: string | null): string => {
      switch (code) {
         case 'SMTP_AUTH_FAILED': {
            return t('errAuth')
         }
         case 'SMTP_HOST_NOT_FOUND': {
            return t('errHostNotFound')
         }
         case 'SMTP_CONNECTION_FAILED': {
            return t('errConnection')
         }
         case 'SMTP_TLS_FAILED': {
            return t('errTls')
         }
         case 'SMTP_RECIPIENT_REJECTED': {
            return t('errRecipientRejected')
         }
         case 'MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED':
         case 'SMS_API_KEY_NOT_CONFIGURED': {
            return t('errNotConfigured')
         }
         case 'SMS_AUTH_FAILED': {
            return t('errSmsAuth')
         }
         case 'SMS_CREDIT_INSUFFICIENT': {
            return t('errSmsCredit')
         }
         case 'SMS_SENDER_INVALID': {
            return t('errSmsSender')
         }
         case 'SMS_RECIPIENT_REJECTED': {
            return t('errSmsRecipient')
         }
         case 'SMS_CONNECTION_FAILED': {
            return t('errConnection')
         }
         default: {
            return t('errGeneric')
         }
      }
   }

   const say = (channel: Channel, text: string, isFailure: boolean) => {
      setNotice((previous) => ({ ...previous, [channel]: text }))
      setFailed((previous) => ({ ...previous, [channel]: isFailure }))
   }

   const save = async (channel: Channel) => {
      setBusy((previous) => ({ ...previous, [channel]: 'save' }))
      try {
         const response = await fetch(API, {
            method: 'PUT',
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(
               channel === 'email'
                  ? { channel, config: emailPayload(email) }
                  : { channel, config: smsPayload(sms) }
            ),
         })
         if (!response.ok) throw new Error('save')
         const view = (await response.json()) as ConfigView
         if (channel === 'email') {
            const next = emailFromView(view.email)
            /* The secret just moved from "typed" to "stored"; a test that
               passed for the typed values still describes this config. */
            if (emailTestPassed) setEmailTestedFor(emailFingerprint(next))
            setEmail(next)
            setSavedEmail(emailFingerprint(next))
         } else {
            const next = smsFromView(view.sms)
            if (smsTestPassed) setSmsTestedFor(smsFingerprint(next))
            setSms(next)
            setSavedSms(smsFingerprint(next))
         }
         say(channel, t('saved'), false)
      } catch {
         say(channel, t('saveFailed'), true)
      } finally {
         setBusy((previous) => ({ ...previous, [channel]: null }))
      }
   }

   const test = async (channel: Channel) => {
      setBusy((previous) => ({ ...previous, [channel]: 'test' }))
      try {
         const result = await postAction(
            channel === 'email'
               ? { channel, action: 'test', config: emailPayload(email) }
               : { channel, action: 'test', config: smsPayload(sms) }
         )
         if (result.ok) {
            if (channel === 'email') {
               setEmailTestedFor(emailFingerprint(email))
            } else {
               setSmsTestedFor(smsFingerprint(sms))
               setCredit(result.credit ?? null)
            }
            say(channel, t('testPassed'), false)
         } else {
            say(channel, `${t('testFailed')} ${errorText(result.error)}`, true)
         }
      } catch {
         say(channel, `${t('testFailed')} ${t('errGeneric')}`, true)
      } finally {
         setBusy((previous) => ({ ...previous, [channel]: null }))
      }
   }

   const send = async (channel: Channel) => {
      setBusy((previous) => ({ ...previous, [channel]: 'send' }))
      try {
         const result = await postAction({
            channel,
            action: 'send',
            config: channel === 'email' ? emailPayload(email) : smsPayload(sms),
            message: {
               to: message[channel].to.trim(),
               subject: message[channel].subject.trim(),
               body: message[channel].body.trim(),
            },
         })
         if (result.ok) {
            say(
               channel,
               channel === 'email' ? t('sentEmail') : t('sentSms'),
               false
            )
         } else {
            say(channel, `${t('sendFailed')} ${errorText(result.error)}`, true)
         }
      } catch {
         say(channel, `${t('sendFailed')} ${t('errGeneric')}`, true)
      } finally {
         setBusy((previous) => ({ ...previous, [channel]: null }))
      }
   }

   const sourceNote = (source: SecretSource) => {
      if (source === 'database') return t('configuredFromDatabase')
      if (source === 'environment') return t('configuredFromEnvironment')
      return t('notConfigured')
   }

   const emailConfigProblem = (): string | null => {
      if (!email.host.trim()) return t('errHostRequired')
      if (!isEmailLike(email.user.trim())) return t('errUserInvalid')
      if (!email.password && !email.passwordConfigured)
         return t('errPasswordRequired')
      if (email.fromAddress.trim() && !isEmailLike(email.fromAddress.trim()))
         return t('errFromAddressInvalid')
      return null
   }

   const smsConfigProblem = (): string | null => {
      if (!sms.apiKey.trim() && !sms.apiKeyConfigured)
         return t('errApiKeyRequired')
      return null
   }

   const messageProblem = (channel: Channel): string | null => {
      const current = message[channel]
      const recipientOk =
         channel === 'email'
            ? isEmailLike(current.to.trim())
            : PHONE_PATTERN.test(current.to.trim())
      if (!recipientOk) return t('errRecipientInvalid')
      if (!current.subject.trim()) return t('errSubjectRequired')
      if (!current.body.trim()) return t('errBodyRequired')
      if (channel === 'sms' && !sms.sender.trim()) return t('errSenderRequired')
      return null
   }

   const statusLine = (channel: Channel) =>
      notice[channel] ? (
         <p
            role="status"
            className={
               failed[channel]
                  ? 'flex min-w-0 items-start gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive'
                  : 'flex min-w-0 items-start gap-2 rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-secondary-foreground'
            }
         >
            {failed[channel] ? (
               <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
               <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <span className="min-w-0">{notice[channel]}</span>
         </p>
      ) : null

   const saveButton = (channel: Channel, problem: string | null) => (
      <div className="flex flex-wrap items-center gap-3">
         <Button
            type="button"
            variant="outline"
            disabled={!ready || busy[channel] !== null || problem !== null}
            onClick={() => void save(channel)}
         >
            {busy[channel] === 'save' ? (
               <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
               <Save className="size-4" aria-hidden />
            )}
            {busy[channel] === 'save' ? t('saving') : t('saveConfig')}
         </Button>
         {problem ? (
            <span className="text-xs text-muted-foreground">{problem}</span>
         ) : null}
      </div>
   )

   const testStep = (channel: Channel, passed: boolean) => (
      <div className="grid grid-cols-1 gap-4">
         <div className="min-w-0">
            <h3 className="font-bold">{t('testTitle')}</h3>
            <p className="text-sm text-muted-foreground">
               {channel === 'email'
                  ? t('testDescriptionEmail')
                  : t('testDescriptionSms')}
            </p>
         </div>
         <div className="flex flex-wrap items-center gap-3">
            <Button
               type="button"
               disabled={!ready || busy[channel] !== null}
               onClick={() => void test(channel)}
            >
               {busy[channel] === 'test' ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
               ) : (
                  <PlugZap className="size-4" aria-hidden />
               )}
               {busy[channel] === 'test' ? t('testing') : t('testButton')}
            </Button>
            {passed ? (
               <span className="flex items-center gap-1.5 text-sm font-medium">
                  <CheckCircle2 className="size-4" aria-hidden />
                  {t('testPassed')}
               </span>
            ) : (
               <span className="text-xs text-muted-foreground">
                  {t('testFirstNote')}
               </span>
            )}
         </div>
         {channel === 'sms' && passed && credit !== null ? (
            <p className="text-sm text-muted-foreground">
               {t('credit', { credit: nf.format(credit) })}
            </p>
         ) : null}
         {statusLine(channel)}
      </div>
   )

   const sendStep = (channel: Channel, passed: boolean) => (
      <div className="grid grid-cols-1 gap-4">
         <div className="min-w-0">
            <h3 className="font-bold">{t('sendTitle')}</h3>
            {passed ? null : (
               <p className="text-sm text-muted-foreground">
                  {t('testFirstNote')}
               </p>
            )}
         </div>
         <label className="grid grid-cols-1 gap-2 text-sm font-medium">
            {channel === 'email' ? t('toEmail') : t('toPhone')}
            <ControlInput
               dir="ltr"
               className={LTR_FIELD}
               inputMode={channel === 'email' ? 'email' : 'tel'}
               autoComplete="off"
               placeholder={
                  channel === 'email'
                     ? t('toEmailPlaceholder')
                     : t('toPhonePlaceholder')
               }
               disabled={!ready || !passed}
               value={message[channel].to}
               onChange={(event) => {
                  setMessage((previous) => ({
                     ...previous,
                     [channel]: {
                        ...previous[channel],
                        to: event.target.value,
                     },
                  }))
               }}
            />
         </label>
         <label className="grid grid-cols-1 gap-2 text-sm font-medium">
            {t('subject')}
            <ControlInput
               className={FIELD}
               placeholder={t('subjectPlaceholder')}
               disabled={!ready || !passed}
               value={message[channel].subject}
               onChange={(event) => {
                  setMessage((previous) => ({
                     ...previous,
                     [channel]: {
                        ...previous[channel],
                        subject: event.target.value,
                     },
                  }))
               }}
            />
         </label>
         <label className="grid grid-cols-1 gap-2 text-sm font-medium">
            {t('body')}
            <ControlTextarea
               className={`${FIELD} h-auto min-h-28 resize-y py-3 leading-7`}
               placeholder={t('bodyPlaceholder')}
               disabled={!ready || !passed}
               value={message[channel].body}
               onChange={(event) => {
                  setMessage((previous) => ({
                     ...previous,
                     [channel]: {
                        ...previous[channel],
                        body: event.target.value,
                     },
                  }))
               }}
            />
         </label>
         {statusLine(channel)}
      </div>
   )

   if (loadError) {
      return (
         <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
         >
            {loadError}
         </p>
      )
   }

   return (
      <div className="grid min-w-0 grid-cols-1 gap-8">
         <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
            {t('sensitiveNote')}
         </p>

         <section aria-label={t('emailSection')} className="min-w-0">
            <div className="mb-4 flex min-w-0 items-start gap-3">
               <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <Mail className="size-5" aria-hidden />
               </span>
               <div className="min-w-0">
                  <h2 className="text-base font-bold">{t('emailSection')}</h2>
                  <p className="text-sm text-muted-foreground">
                     {t('emailSectionDescription')}
                  </p>
               </div>
            </div>
            <form
               onSubmit={(event) => {
                  event.preventDefault()
                  if (emailTestPassed && !messageProblem('email'))
                     void send('email')
               }}
            >
               <AdminWizard
                  loading={!ready || busy.email === 'send'}
                  submitLabel={
                     busy.email === 'send' ? t('sending') : t('sendButton')
                  }
                  submitDisabled={
                     !emailTestPassed || messageProblem('email') !== null
                  }
                  steps={[
                     {
                        id: 'email-config',
                        label: t('stepConfig'),
                        validate: () => emailConfigProblem() === null,
                        validationMessage: emailConfigProblem() ?? undefined,
                        hasError: ready && emailConfigProblem() !== null,
                        content: (
                           <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('host')}
                                 <ControlInput
                                    dir="ltr"
                                    className={LTR_FIELD}
                                    autoComplete="off"
                                    placeholder={t('hostPlaceholder')}
                                    disabled={!ready}
                                    value={email.host}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          host: event.target.value,
                                       })
                                    }}
                                 />
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('port')}
                                 <ControlInput
                                    dir="ltr"
                                    className={LTR_FIELD}
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder={t('portPlaceholder')}
                                    disabled={!ready}
                                    value={email.port}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          port: event.target.value.replaceAll(
                                             /\D/g,
                                             ''
                                          ),
                                       })
                                    }}
                                 />
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('user')}
                                 <ControlInput
                                    dir="ltr"
                                    className={LTR_FIELD}
                                    autoComplete="off"
                                    placeholder={t('userPlaceholder')}
                                    disabled={!ready}
                                    value={email.user}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          user: event.target.value,
                                       })
                                    }}
                                 />
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('password')}
                                 <ControlInput
                                    dir="ltr"
                                    type="password"
                                    className={LTR_FIELD}
                                    autoComplete="new-password"
                                    placeholder={
                                       email.passwordConfigured
                                          ? t('secretStoredPlaceholder')
                                          : t('passwordPlaceholder')
                                    }
                                    disabled={!ready}
                                    value={email.password}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          password: event.target.value,
                                       })
                                    }}
                                 />
                                 <span className="text-xs font-normal text-muted-foreground">
                                    {sourceNote(email.passwordSource)}
                                 </span>
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('fromName')}
                                 <ControlInput
                                    className={FIELD}
                                    placeholder={t('fromNamePlaceholder')}
                                    disabled={!ready}
                                    value={email.fromName}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          fromName: event.target.value,
                                       })
                                    }}
                                 />
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('fromAddress')}
                                 <ControlInput
                                    dir="ltr"
                                    className={LTR_FIELD}
                                    autoComplete="off"
                                    placeholder={t('fromAddressPlaceholder')}
                                    disabled={!ready}
                                    value={email.fromAddress}
                                    onChange={(event) => {
                                       setEmail({
                                          ...email,
                                          fromAddress: event.target.value,
                                       })
                                    }}
                                 />
                              </label>
                              <div className="flex min-w-0 items-start justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3 sm:col-span-2">
                                 <span className="min-w-0">
                                    <span className="block text-sm font-medium">
                                       {t('secureTls')}
                                    </span>
                                    <span className="block text-xs text-muted-foreground">
                                       {t('secureTlsHint')}
                                    </span>
                                 </span>
                                 <Switch
                                    checked={email.secure}
                                    disabled={!ready}
                                    aria-label={t('secureTls')}
                                    onCheckedChange={(checked) => {
                                       setEmail({ ...email, secure: checked })
                                    }}
                                 />
                              </div>
                              <div className="grid grid-cols-1 gap-3 sm:col-span-2">
                                 {saveButton('email', emailConfigProblem())}
                                 {statusLine('email')}
                              </div>
                           </div>
                        ),
                     },
                     {
                        id: 'email-test',
                        label: t('stepTest'),
                        validate: () => emailTestPassed,
                        validationMessage: t('testFirstNote'),
                        content: testStep('email', emailTestPassed),
                     },
                     {
                        id: 'email-send',
                        label: t('stepSend'),
                        content: sendStep('email', emailTestPassed),
                     },
                  ]}
               />
            </form>
         </section>

         <section aria-label={t('smsSection')} className="min-w-0">
            <div className="mb-4 flex min-w-0 items-start gap-3">
               <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <MessageSquareText className="size-5" aria-hidden />
               </span>
               <div className="min-w-0">
                  <h2 className="text-base font-bold">{t('smsSection')}</h2>
                  <p className="text-sm text-muted-foreground">
                     {t('smsSectionDescription')}
                  </p>
               </div>
            </div>
            <form
               onSubmit={(event) => {
                  event.preventDefault()
                  if (smsTestPassed && !messageProblem('sms')) void send('sms')
               }}
            >
               <AdminWizard
                  loading={!ready || busy.sms === 'send'}
                  submitLabel={
                     busy.sms === 'send' ? t('sending') : t('sendButton')
                  }
                  submitDisabled={
                     !smsTestPassed || messageProblem('sms') !== null
                  }
                  steps={[
                     {
                        id: 'sms-config',
                        label: t('stepConfig'),
                        validate: () => smsConfigProblem() === null,
                        validationMessage: smsConfigProblem() ?? undefined,
                        hasError: ready && smsConfigProblem() !== null,
                        content: (
                           <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 <span>{t('provider')}</span>
                                 <Select
                                    value={sms.provider}
                                    disabled={!ready}
                                    onValueChange={(value) => {
                                       setSms({
                                          ...sms,
                                          provider: value as 'sms.ir',
                                       })
                                    }}
                                 >
                                    <SelectTrigger
                                       aria-label={t('provider')}
                                       className="h-11 w-full min-w-0 border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent"
                                    >
                                       <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                       <SelectItem value="sms.ir">
                                          {t('providerSmsIr')}
                                       </SelectItem>
                                    </SelectContent>
                                 </Select>
                                 <span className="text-xs font-normal text-muted-foreground">
                                    {t('providerHint')}
                                 </span>
                              </div>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium">
                                 {t('sender')}
                                 <ControlInput
                                    dir="ltr"
                                    className={LTR_FIELD}
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder={t('senderPlaceholder')}
                                    disabled={!ready}
                                    value={sms.sender}
                                    onChange={(event) => {
                                       setSms({
                                          ...sms,
                                          sender: event.target.value.replaceAll(
                                             /\D/g,
                                             ''
                                          ),
                                       })
                                    }}
                                 />
                                 <span className="text-xs font-normal text-muted-foreground">
                                    {t('senderHint')}
                                 </span>
                              </label>
                              <label className="grid grid-cols-1 gap-2 text-sm font-medium sm:col-span-2">
                                 {t('apiKey')}
                                 <ControlInput
                                    dir="ltr"
                                    type="password"
                                    className={LTR_FIELD}
                                    autoComplete="new-password"
                                    placeholder={
                                       sms.apiKeyConfigured
                                          ? t('secretStoredPlaceholder')
                                          : t('apiKeyPlaceholder')
                                    }
                                    disabled={!ready}
                                    value={sms.apiKey}
                                    onChange={(event) => {
                                       setSms({
                                          ...sms,
                                          apiKey: event.target.value,
                                       })
                                    }}
                                 />
                                 <span className="text-xs font-normal text-muted-foreground">
                                    {sourceNote(sms.apiKeySource)}
                                 </span>
                              </label>
                              <div className="grid grid-cols-1 gap-3 sm:col-span-2">
                                 {saveButton('sms', smsConfigProblem())}
                                 {statusLine('sms')}
                              </div>
                           </div>
                        ),
                     },
                     {
                        id: 'sms-test',
                        label: t('stepTest'),
                        validate: () => smsTestPassed,
                        validationMessage: t('testFirstNote'),
                        content: testStep('sms', smsTestPassed),
                     },
                     {
                        id: 'sms-send',
                        label: t('stepSend'),
                        content: sendStep('sms', smsTestPassed),
                     },
                  ]}
               />
            </form>
         </section>

         {ready ? null : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
               <Loader2 className="size-4 animate-spin" aria-hidden />
               {t('loading')}
            </p>
         )}
      </div>
   )
}

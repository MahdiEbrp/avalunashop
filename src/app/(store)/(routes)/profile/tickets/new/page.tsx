'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuthenticated } from '@/hooks/useAuthentication'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ArrowRightIcon, SendIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type SyntheticEvent, useState } from 'react'

import { UserCombobox } from '../../components/switcher'

const API_TICKETS = '/api/tickets' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const

export default function NewTicketPage() {
   const t = useTranslations(MESSAGE_NAMESPACE.profileTickets)
   const { authenticated } = useAuthenticated()
   const router = useRouter()
   const [subject, setSubject] = useState('')
   const [body, setBody] = useState('')
   const [error, setError] = useState<string | null>(null)
   const [saving, setSaving] = useState(false)

   async function submit(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      if (saving) return

      setSaving(true)
      setError(null)
      try {
         const response = await fetch(API_TICKETS, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ subject, body }),
         })

         if (!response.ok) {
            setError(t('createError'))
            return
         }

         const created = (await response.json()) as { id: string }
         const formatProfileTicketsCreatedId = () => {
            const formatted = `/profile/tickets/${created.id}` as const
            return formatted
         }
         router.push(formatProfileTicketsCreatedId())
      } catch {
         setError(t('createError'))
      } finally {
         setSaving(false)
      }
   }

   if (!authenticated) return null

   return (
      <div className="pb-8" dir="rtl">
         <div className="mb-4">
            <UserCombobox initialValue="/profile/tickets" />
         </div>

         <Card>
            <CardContent className="py-4">
               <h1 className="text-base font-semibold">{t('newTitle')}</h1>
               <p className="mt-1 text-sm text-muted-foreground">
                  {t('newDesc')}
               </p>

               <form
                  onSubmit={(event) => void submit(event)}
                  className="mt-4 space-y-3"
               >
                  <label className="block">
                     <span className="mb-1.5 block text-xs font-medium">
                        {t('subjectLabel')}
                     </span>
                     <Input
                        value={subject}
                        onChange={(event) => {
                           setSubject(event.target.value)
                        }}
                        required
                        maxLength={120}
                        placeholder={t('subjectPlaceholder')}
                     />
                  </label>

                  <label className="block">
                     <span className="mb-1.5 block text-xs font-medium">
                        {t('bodyLabel')}
                     </span>
                     <Textarea
                        value={body}
                        onChange={(event) => {
                           setBody(event.target.value)
                        }}
                        required
                        rows={6}
                        maxLength={5000}
                        placeholder={t('bodyPlaceholder')}
                     />
                  </label>

                  {error ? (
                     <p role="alert" className="text-sm text-tone-danger-text">
                        {error}
                     </p>
                  ) : null}

                  <div className="flex items-center justify-between gap-2">
                     <Button asChild variant="outline" size="sm">
                        <Link href="/profile/tickets">
                           <ArrowRightIcon
                              className="me-1.5 h-4 w-4"
                              aria-hidden="true"
                           />
                           {t('backToList')}
                        </Link>
                     </Button>
                     <Button type="submit" size="sm" disabled={saving}>
                        <SendIcon
                           className="me-1.5 h-4 w-4"
                           aria-hidden="true"
                        />
                        {t('submit')}
                     </Button>
                  </div>
               </form>
            </CardContent>
         </Card>
      </div>
   )
}

'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { SelectField } from '@/components/ui/select-field'
import { type SyntheticEvent, useState } from 'react'

type Status = 'OPEN' | 'IN_PROGRESS' | 'CLOSED'
interface Labels {
   open: string
   inProgress: string
   closed: string
   save: string
   updated: string
   failed: string
}

interface InquiryStatusFormProps {
   readonly id: string
   readonly initialStatus: Status
   readonly labels: Labels
}

export function InquiryStatusForm({
   id,
   initialStatus,
   labels,
}: InquiryStatusFormProps) {
   const [status, setStatus] = useState<Status>(initialStatus)
   const [message, setMessage] = useState('')
   const [pending, setPending] = useState(false)
   async function submit(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      setPending(true)
      setMessage('')
      try {
         const response = await fetch(
            `/api/admin/contact-inquiries/${encodeURIComponent(id)}`,
            {
               method: 'PATCH',
               headers: { 'content-type': 'application/json' },
               body: JSON.stringify({ status }),
            }
         )
         if (!response.ok) throw new Error('Update failed')
         setMessage(labels.updated)
      } catch {
         setMessage(labels.failed)
      } finally {
         setPending(false)
      }
   }
   return (
      <form
         onSubmit={(event) => {
            void submit(event)
         }}
         className="flex flex-wrap items-center gap-2"
      >
         <label className="sr-only" htmlFor={`status-${id}`}>
            {labels.save}
         </label>
         <SelectField
            id={`status-${id}`}
            value={status}
            onChange={(event) => {
               setStatus(event.target.value as Status)
            }}
            className="rounded-md border border-input bg-card px-3 py-2"
         >
            <option value="OPEN">{labels.open}</option>
            <option value="IN_PROGRESS">{labels.inProgress}</option>
            <option value="CLOSED">{labels.closed}</option>
         </SelectField>
         <ButtonBase
            disabled={pending}
            className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-60"
         >
            {labels.save}
         </ButtonBase>
         {message && (
            <span role="status" className="text-xs text-muted-foreground">
               {message}
            </span>
         )}
      </form>
   )
}

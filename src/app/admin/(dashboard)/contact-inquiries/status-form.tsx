'use client'

import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ButtonBase } from '@/components/ui/button-base'
import { type SyntheticEvent, useState } from 'react'

const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const UPDATE_FAILED = 'Update failed' as const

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
         const formatApiAdminContactInquiriesEncodeUricomponent_ = () => {
            const formatted =
               `/api/admin/contact-inquiries/${encodeURIComponent(id)}` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminContactInquiriesEncodeUricomponent_(),
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify({ status }),
            }
         )
         if (!response.ok) throw new Error(UPDATE_FAILED)
         setMessage(labels.updated)
      } catch {
         setMessage(labels.failed)
      } finally {
         setPending(false)
      }
   }
   const formatStatusId = () => {
      const formatted = `status-${id}` as const
      return formatted
   }
   return (
      <form
         onSubmit={(event) => {
            void submit(event)
         }}
         className="flex flex-wrap items-center gap-2"
      >
         <label className="sr-only" htmlFor={formatStatusId()}>
            {labels.save}
         </label>
         <Select
            dir="rtl"
            value={status}
            onValueChange={(value) => {
               setStatus(value as Status)
            }}
         >
            <SelectTrigger
               id={formatStatusId()}
               className="h-10 w-auto min-w-40 border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
            >
               <SelectValue />
            </SelectTrigger>
            <SelectContent>
               <SelectItem value="OPEN">{labels.open}</SelectItem>
               <SelectItem value="IN_PROGRESS">{labels.inProgress}</SelectItem>
               <SelectItem value="CLOSED">{labels.closed}</SelectItem>
            </SelectContent>
         </Select>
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

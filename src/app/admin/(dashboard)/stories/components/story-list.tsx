'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { Modal } from '@/components/admin/ui/modal'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { type StoryScheduleState, storyScheduleState } from '@/lib/stories'
import { CirclePlayIcon, PencilIcon, TrashIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const STORIES_API = '/api/admin/stories' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const METHOD_PATCH = 'PATCH' as const
const METHOD_DELETE = 'DELETE' as const

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export interface StoryListItem {
   id: string
   caption: string
   image: string
   linkUrl: string | null
   linkLabel: string | null
   sortOrder: number
   isActive: boolean
   startsAt: string | null
   endsAt: string | null
}

const STATUS_KEYS: Record<StoryScheduleState, string> = {
   live: 'statusLive',
   scheduled: 'statusScheduled',
   ended: 'statusEnded',
   inactive: 'statusInactive',
}

const STATUS_TONES: Record<
   StoryScheduleState,
   'success' | 'info' | 'warning' | 'neutral'
> = {
   live: 'success',
   scheduled: 'info',
   ended: 'warning',
   inactive: 'neutral',
}

/**
 * The stories list: one direct row per story — ring thumbnail, caption,
 * schedule status, order — with toggle, edit and delete inline. No stats
 * cards, no filters; the ring rarely holds more than a screenful.
 */
export function StoryList({ stories }: Readonly<{ stories: StoryListItem[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminStories)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [pendingId, setPendingId] = useState<string | null>(null)
   const [deleteTarget, setDeleteTarget] = useState<StoryListItem | null>(null)

   if (stories.length === 0) {
      return (
         <AdminEmptyState
            icon={CirclePlayIcon}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            action={
               <Button asChild>
                  <Link href="/admin/stories/new">{t('newStory')}</Link>
               </Button>
            }
         />
      )
   }

   const toggleActive = async (story: StoryListItem) => {
      try {
         setPendingId(story.id)
         const response = await fetch(`${STORIES_API}/${story.id}`, {
            method: METHOD_PATCH,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ isActive: !story.isActive }),
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            throw new Error(`Story toggle failed with ${response.status}`)
         }
         toast.success(t('saved'))
         router.refresh()
      } catch {
         toast.error(t('toggleFailedToast'))
      } finally {
         setPendingId(null)
      }
   }

   const deleteStory = async () => {
      if (!deleteTarget) return
      try {
         setPendingId(deleteTarget.id)
         const response = await fetch(`${STORIES_API}/${deleteTarget.id}`, {
            method: METHOD_DELETE,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            throw new Error(`Story delete failed with ${response.status}`)
         }
         toast.success(t('deletedToast'))
         setDeleteTarget(null)
         router.refresh()
      } catch {
         toast.error(t('deleteFailedToast'))
      } finally {
         setPendingId(null)
      }
   }

   return (
      <>
         <Modal
            title={commonT('delete')}
            description={t('deleteConfirm')}
            isOpen={deleteTarget !== null}
            onClose={() => {
               setDeleteTarget(null)
            }}
         >
            <div className="flex w-full items-center justify-end gap-2 pt-6">
               <Button
                  disabled={pendingId !== null}
                  variant="outline"
                  onClick={() => {
                     setDeleteTarget(null)
                  }}
               >
                  {commonT('cancel')}
               </Button>
               <Button
                  disabled={pendingId !== null}
                  variant="destructive"
                  onClick={() => {
                     void deleteStory()
                  }}
               >
                  {commonT('confirmContinue')}
               </Button>
            </div>
         </Modal>
         <ul className="grid min-w-0 gap-2">
            {stories.map((story) => {
               const state = storyScheduleState(story)
               const pending = pendingId === story.id
               return (
                  <li
                     key={story.id}
                     className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-border"
                  >
                     <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-muted ring-2 ring-primary/60">
                        <Image
                           src={story.image}
                           alt=""
                           fill
                           sizes="56px"
                           className="object-cover"
                        />
                     </span>
                     <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                           {story.caption}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                           {t('colSort')}: {nf.format(story.sortOrder)}
                        </span>
                     </span>
                     <Badge tone={STATUS_TONES[state]}>
                        {t(STATUS_KEYS[state] as never)}
                     </Badge>
                     <span className="flex shrink-0 items-center gap-1">
                        <Button
                           type="button"
                           size="sm"
                           variant="ghost"
                           disabled={pending}
                           aria-label={
                              story.isActive ? t('deactivate') : t('activate')
                           }
                           onClick={() => {
                              void toggleActive(story)
                           }}
                        >
                           {story.isActive ? t('deactivate') : t('activate')}
                        </Button>
                        <Button asChild size="sm" variant="ghost">
                           <Link
                              href={`/admin/stories/${story.id}`}
                              aria-label={commonT('edit')}
                           >
                              <PencilIcon
                                 className="size-4"
                                 aria-hidden="true"
                              />
                           </Link>
                        </Button>
                        <Button
                           type="button"
                           size="sm"
                           variant="ghost"
                           disabled={pending}
                           aria-label={commonT('delete')}
                           onClick={() => {
                              setDeleteTarget(story)
                           }}
                        >
                           <TrashIcon className="size-4" aria-hidden="true" />
                        </Button>
                     </span>
                  </li>
               )
            })}
         </ul>
      </>
   )
}

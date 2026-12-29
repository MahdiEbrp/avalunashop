'use client'

import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import { MediaField } from '@/components/admin/shared/media-field'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import {
   Form,
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { zodResolver } from '@hookform/resolvers/zod'
import { createTranslator, useTranslations } from 'next-intl'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { type Resolver, useForm, useWatch } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const MAX_CAPTION_120 = 120
const MAX_LINK_URL_300 = 300
const MAX_LINK_LABEL_60 = 60
const MAX_SORT_ORDER_100000 = 100_000
const ADMIN_STORIES_NAMESPACE = 'adminStories' as const
const STORE_STORIES_NAMESPACE = 'storeStories' as const
const PERSIAN_LOCALE = 'fa' as const
const STORIES_PATH = '/admin/stories' as const
const STORIES_API = '/api/admin/stories' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const METHOD_PATCH = 'PATCH' as const
const METHOD_POST = 'POST' as const
const DAY_START_SUFFIX = 'T00:00:00.000Z' as const
const DAY_END_SUFFIX = 'T23:59:59.999Z' as const

const schemaT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_STORIES_NAMESPACE,
})

const storyFormSchema = z
   .object({
      caption: z
         .string()
         .trim()
         .min(1, schemaT('captionRequired'))
         .max(MAX_CAPTION_120, schemaT('captionTooLong')),
      image: z.string().min(1, schemaT('imageRequired')),
      linkUrl: z.string().trim().max(MAX_LINK_URL_300).optional().nullable(),
      linkLabel: z.string().trim().max(MAX_LINK_LABEL_60).optional().nullable(),
      /* Gregorian ISO days (yyyy-mm-dd) from the Jalali picker; the API
         stores instants, so submit expands them to day bounds. */
      startsAt: z.string().optional().nullable(),
      endsAt: z.string().optional().nullable(),
      isActive: z.boolean().default(true),
      sortOrder: z.coerce
         .number()
         .int()
         .min(0)
         .max(MAX_SORT_ORDER_100000)
         .default(0),
   })
   .refine(
      (value) =>
         !value.startsAt || !value.endsAt || value.endsAt >= value.startsAt,
      { message: schemaT('scheduleInvalid'), path: ['endsAt'] }
   )

export type StoryFormValues = z.infer<typeof storyFormSchema>

export interface StoryFormInitialData {
   id: string
   caption: string
   image: string
   linkUrl: string | null
   linkLabel: string | null
   sortOrder: number
   isActive: boolean
   startsAt: Date | string | null
   endsAt: Date | string | null
}

/* Same field styling as the banner form: no border, no focus ring — a
   distinct token background carries the focused state. */
const inputClass =
   'min-w-0 border-transparent bg-muted shadow-none focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0'

const dayOf = (value: Date | string | null | undefined) =>
   value ? new Date(value).toISOString().slice(0, 10) : null

function defaults(initialData: StoryFormInitialData | null): StoryFormValues {
   return {
      caption: initialData?.caption ?? '',
      image: initialData?.image ?? '',
      linkUrl: initialData?.linkUrl ?? null,
      linkLabel: initialData?.linkLabel ?? null,
      startsAt: dayOf(initialData?.startsAt),
      endsAt: dayOf(initialData?.endsAt),
      isActive: initialData?.isActive ?? true,
      sortOrder: initialData?.sortOrder ?? 0,
   }
}

function buildPayload(data: StoryFormValues) {
   return {
      caption: data.caption.trim(),
      image: data.image,
      linkUrl: data.linkUrl?.trim() ? data.linkUrl.trim() : null,
      linkLabel: data.linkLabel?.trim() ? data.linkLabel.trim() : null,
      /* The picker holds Gregorian days; the stored window is inclusive,
         so the end day expands to its last instant. */
      startsAt: data.startsAt ? `${data.startsAt}${DAY_START_SUFFIX}` : null,
      endsAt: data.endsAt ? `${data.endsAt}${DAY_END_SUFFIX}` : null,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
   }
}

function RequiredMark() {
   return (
      <span aria-hidden="true" className="text-destructive">
         {' *'}
      </span>
   )
}

/** Live phone-frame preview: 9:16 image, caption overlay, link button. */
function StoryPreview({
   caption,
   image,
   linkUrl,
   linkLabel,
}: Readonly<{
   caption: string
   image: string
   linkUrl: string | null
   linkLabel: string | null
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminStories)
   const storeT = useTranslations(STORE_STORIES_NAMESPACE)
   return (
      <div className="min-w-0 space-y-3">
         <p className="text-sm font-semibold">{t('preview')}</p>
         <div className="mx-auto w-full max-w-60 min-w-0 overflow-hidden rounded-3xl bg-secondary ring-1 ring-border">
            <div className="relative aspect-story w-full">
               {image ? (
                  <Image
                     src={image}
                     alt=""
                     fill
                     sizes="240px"
                     className="object-cover"
                  />
               ) : (
                  <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
                     {t('previewEmpty')}
                  </div>
               )}
               <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
               />
               <div className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-2 text-white drop-shadow">
                  {caption ? (
                     <span className="text-sm leading-6 font-bold">
                        {caption}
                     </span>
                  ) : null}
                  {linkUrl?.trim() ? (
                     <span className="inline-flex min-h-9 items-center rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground">
                        {linkLabel?.trim() || storeT('view')}
                     </span>
                  ) : null}
               </div>
            </div>
         </div>
         <p className="text-center text-2xs text-muted-foreground">
            {t('previewHint')}
         </p>
      </div>
   )
}

/**
 * Story editor: one simple page — fields on one side, the live phone-frame
 * preview on the other — rather than the banner wizard, because a story has
 * half the fields and the preview is the point.
 */
export function StoryForm({
   initialData,
}: Readonly<{ initialData: StoryFormInitialData | null }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminStories)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [loading, setLoading] = useState(false)

   const form = useForm<StoryFormValues>({
      resolver: zodResolver(
         storyFormSchema
      ) as unknown as Resolver<StoryFormValues>,
      defaultValues: defaults(initialData),
   })
   useUnsavedChangesGuard(form.formState.isDirty && !loading)

   const watched = useWatch({ control: form.control })
   const { caption, image, linkUrl, linkLabel, startsAt, endsAt } = watched
   const scheduleError = form.formState.errors.endsAt?.message

   const submit = async (data: StoryFormValues) => {
      try {
         setLoading(true)
         const response = await fetch(
            initialData ? `${STORIES_API}/${initialData.id}` : STORIES_API,
            {
               method: initialData ? METHOD_PATCH : METHOD_POST,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(buildPayload(data)),
               cache: FETCH_CACHE_NO_STORE,
            }
         )
         if (!response.ok) {
            throw new Error(`Story save failed with ${response.status}`)
         }
         toast.success(initialData ? t('updatedToast') : t('createdToast'))
         router.refresh()
         router.push(STORIES_PATH)
      } catch {
         toast.error(t('saveFailedToast'))
      } finally {
         setLoading(false)
      }
   }

   return (
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-(--grid-thread)">
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  event.preventDefault()
                  void form.handleSubmit(submit)()
               }}
               className="grid min-w-0 gap-5"
            >
               <FormField
                  control={form.control}
                  name="caption"
                  render={({ field }) => (
                     <FormItem className="min-w-0">
                        <span className="flex items-center">
                           <FormLabel>{t('caption')}</FormLabel>
                           <RequiredMark />
                        </span>
                        <FormControl>
                           <Input
                              disabled={loading}
                              aria-required="true"
                              placeholder={t('captionPlaceholder')}
                              className={inputClass}
                              {...field}
                              value={field.value ?? ''}
                           />
                        </FormControl>
                        <FormDescription>{t('captionDesc')}</FormDescription>
                        <FormMessage />
                     </FormItem>
                  )}
               />

               <FormField
                  control={form.control}
                  name="image"
                  render={({ field }) => (
                     <FormItem className="min-w-0">
                        <span className="flex items-center">
                           <FormLabel>{t('image')}</FormLabel>
                           <RequiredMark />
                        </span>
                        <FormDescription>{t('imageDesc')}</FormDescription>
                        <FormControl>
                           <MediaField
                              layout="stacked"
                              value={field.value ? [field.value] : []}
                              disabled={loading}
                              onChange={(url) => {
                                 field.onChange(url)
                              }}
                              onRemove={() => {
                                 field.onChange('')
                              }}
                           />
                        </FormControl>
                        <FormMessage />
                     </FormItem>
                  )}
               />

               <div className="grid min-w-0 gap-5 sm:grid-cols-2">
                  <FormField
                     control={form.control}
                     name="linkUrl"
                     render={({ field }) => (
                        <FormItem className="min-w-0">
                           <FormLabel>{t('linkUrl')}</FormLabel>
                           <FormControl>
                              <Input
                                 disabled={loading}
                                 dir="ltr"
                                 placeholder={t('linkUrlPlaceholder')}
                                 className={inputClass}
                                 {...field}
                                 value={field.value ?? ''}
                              />
                           </FormControl>
                           <FormDescription>{t('linkUrlDesc')}</FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name="linkLabel"
                     render={({ field }) => (
                        <FormItem className="min-w-0">
                           <FormLabel>{t('linkLabel')}</FormLabel>
                           <FormControl>
                              <Input
                                 disabled={loading}
                                 placeholder={t('linkLabelPlaceholder')}
                                 className={inputClass}
                                 {...field}
                                 value={field.value ?? ''}
                              />
                           </FormControl>
                           <FormDescription>
                              {t('linkLabelDesc')}
                           </FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </div>

               <fieldset className="grid min-w-0 gap-4">
                  <legend className="text-sm font-semibold">
                     {t('schedule')}
                  </legend>
                  <p className="text-xs text-muted-foreground">
                     {t('scheduleDesc')}
                  </p>
                  <div className="grid min-w-0 gap-1.5">
                     <JalaliDateRangeField
                        value={{ from: startsAt ?? null, to: endsAt ?? null }}
                        onChange={({ from, to }) => {
                           form.setValue('startsAt', from, {
                              shouldDirty: true,
                              shouldValidate: true,
                           })
                           form.setValue('endsAt', to, {
                              shouldDirty: true,
                              shouldValidate: true,
                           })
                        }}
                        label={t('schedule')}
                        placeholder={t('schedulePlaceholder')}
                        disabled={loading}
                        clearable
                        allowPartial
                        allowFutureDays
                        triggerClassName="min-h-11 w-full"
                     />
                     {scheduleError ? (
                        <p role="alert" className="text-xs text-destructive">
                           {scheduleError}
                        </p>
                     ) : null}
                  </div>
               </fieldset>

               <div className="grid min-w-0 gap-5 sm:grid-cols-2">
                  <FormField
                     control={form.control}
                     name="sortOrder"
                     render={({ field }) => (
                        <FormItem className="min-w-0">
                           <FormLabel>{t('sortOrder')}</FormLabel>
                           <FormControl>
                              <Input
                                 type="number"
                                 disabled={loading}
                                 className={inputClass}
                                 {...field}
                              />
                           </FormControl>
                           <FormDescription>
                              {t('sortOrderDesc')}
                           </FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name="isActive"
                     render={({ field }) => (
                        <FormItem className="flex flex-row items-start gap-3 rounded-xl bg-muted/40 p-4">
                           <FormControl>
                              <Checkbox
                                 checked={field.value}
                                 onCheckedChange={field.onChange}
                              />
                           </FormControl>
                           <div className="min-w-0 space-y-1 leading-none">
                              <FormLabel>{t('isActive')}</FormLabel>
                              <FormDescription>
                                 {t('isActiveDesc')}
                              </FormDescription>
                           </div>
                        </FormItem>
                     )}
                  />
               </div>

               <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button disabled={loading} type="submit">
                     {loading ? commonT('saving') : commonT('saveChanges')}
                  </Button>
                  <Button
                     type="button"
                     variant="ghost"
                     disabled={loading}
                     onClick={() => {
                        router.push(STORIES_PATH)
                     }}
                  >
                     {commonT('cancel')}
                  </Button>
               </div>
            </form>
         </Form>
         <StoryPreview
            caption={caption ?? ''}
            image={image ?? ''}
            linkUrl={linkUrl ?? null}
            linkLabel={linkLabel ?? null}
         />
      </div>
   )
}

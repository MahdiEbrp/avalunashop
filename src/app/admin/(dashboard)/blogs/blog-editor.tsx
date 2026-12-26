'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { MediaField } from '@/components/admin/shared/media-field'
import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { SelectField } from '@/components/ui/select-field'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { slugify } from '@/lib/slugify'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useRouter } from 'next/navigation'
import { type SyntheticEvent, useState } from 'react'

const RETURN_NEW_DATE_DATE_GET__60000 = 60_000
const SLICE_16 = 16
const API_ADMIN_BLOGS = '/api/admin/blogs' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const BLOG_SLUG_TAKEN_2 = 'BLOG_SLUG_TAKEN' as const
const INVALID_BLOG_2 = 'INVALID_BLOG' as const
const ADMIN_BLOGS = '/admin/blogs' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const DELETE_FAILED_2 = 'DELETE_FAILED' as const
const TITLE = 'title' as const
const SLUG = 'slug' as const
const IMAGE = 'image' as const
const DESCRIPTION = 'description' as const
const CONTENT = 'content' as const
const CATEGORIES = 'categories' as const
const KEYWORDS = 'keywords' as const
const AUTHOR_ID = 'authorId' as const
const IS_PUBLISHED = 'isPublished' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_blogs_blog_editor' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface BlogEditorValues {
   slug: string
   title: string
   image: string
   description: string
   content: string
   categories: string[]
   keywords: string[]
   authorId: string
   isPublished: boolean
   publishedAt: string | null
}

export interface BlogAuthorOption {
   id: string
   name: string | null
   email: string
}

function toLocalInput(value: string | null) {
   if (!value) return ''
   const date = new Date(value)
   return new Date(
      date.getTime() -
         date.getTimezoneOffset() * RETURN_NEW_DATE_DATE_GET__60000
   )
      .toISOString()
      .slice(0, SLICE_16)
}

export function BlogEditor({
   initial,
   authors,
   defaultAuthorId,
}: Readonly<{
   initial: BlogEditorValues | null
   authors: BlogAuthorOption[]
   /* The signed-in administrator's own author row, preselected on a new
      post so staff publish under their own name by default. */
   defaultAuthorId?: string | null
}>) {
   const router = useRouter()
   const t = useTranslations(MESSAGE_NAMESPACE.adminBlogs)
   const [confirmDelete, setConfirmDelete] = useState(false)
   const [values, setValues] = useState<BlogEditorValues>(
      initial ?? {
         slug: '',
         title: '',
         image: '',
         description: '',
         content: '',
         categories: [],
         keywords: [],
         authorId:
            authors.find((author) => author.id === defaultAuthorId)?.id ??
            authors[0]?.id ??
            '',
         isPublished: false,
         publishedAt: null,
      }
   )
   const [scheduledAt, setScheduledAt] = useState(
      toLocalInput(initial?.publishedAt ?? null)
   )
   const [busy, setBusy] = useState(false)
   const [error, setError] = useState('')
   const editing = initial !== null

   function update<K extends keyof BlogEditorValues>(
      key: K,
      value: BlogEditorValues[K]
   ) {
      setValues((current) => ({ ...current, [key]: value }))
   }

   function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      void save()
   }

   async function save() {
      setBusy(true)
      setError('')
      const slug = values.slug.trim() || slugify(values.title)
      let publishedAt: string | null = null
      if (scheduledAt) {
         const parsed = new Date(scheduledAt)
         if (Number.isNaN(parsed.getTime())) {
            setError(runtimeT('setErrorLine93'))
            setBusy(false)
            return
         }
         publishedAt = parsed.toISOString()
      }
      try {
         const formatApiAdminBlogsLine130 = () => {
            const formatted =
               `/api/admin/blogs/${encodeURIComponent(initial?.slug ?? '')}` as const
            return formatted
         }
         const response = await fetch(
            editing ? formatApiAdminBlogsLine130() : API_ADMIN_BLOGS,
            {
               method: editing ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               cache: FETCH_CACHE_NO_STORE,
               body: JSON.stringify({ ...values, slug, publishedAt }),
            }
         )
         if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
               message?: string
            } | null
            let message = runtimeT('messageLine115')
            if (payload?.message === BLOG_SLUG_TAKEN_2)
               message = runtimeT('messageLine117')
            else if (payload?.message === INVALID_BLOG_2)
               message = runtimeT('messageLine119')
            setError(message)
            return
         }
         router.push(ADMIN_BLOGS)
         router.refresh()
      } catch {
         setError(runtimeT('setErrorLine126'))
      } finally {
         setBusy(false)
      }
   }

   async function remove() {
      if (!initial) return
      setBusy(true)
      try {
         const formatApiAdminBlogsLine165 =
            `/api/admin/blogs/${encodeURIComponent(initial?.slug ?? '')}` as const
         const response = await fetch(formatApiAdminBlogsLine165, {
            method: HTTP_DELETE_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(DELETE_FAILED_2)
         router.push(ADMIN_BLOGS)
         router.refresh()
      } catch {
         setError(runtimeT('setErrorLine144'))
      } finally {
         setBusy(false)
      }
   }

   const fieldClass =
      'w-full rounded-md border border-input bg-card px-3 py-2 text-sm'

   return (
      <form
         onSubmit={handleSubmit}
         className="mx-auto max-w-4xl space-y-5 py-5 sm:py-6"
      >
         <label className="block space-y-1">
            <span>{runtimeT('textLine158')}</span>
            <ControlInput
               required
               maxLength={200}
               className={fieldClass}
               value={values.title}
               onChange={(event) => {
                  update(TITLE, event.target.value)
               }}
            />
         </label>
         <label className="block space-y-1">
            <span>{runtimeT('textLine170')}</span>
            <ControlInput
               maxLength={160}
               className={fieldClass}
               dir="ltr"
               value={values.slug}
               onChange={(event) => {
                  update(SLUG, slugify(event.target.value))
               }}
               placeholder={slugify(values.title)}
            />
            <span className="text-xs text-muted-foreground">
               {runtimeT('textLine181')}
            </span>
         </label>
         <div className="space-y-2">
            <span className="text-sm font-medium">
               {runtimeT('textLine186')}
            </span>
            <MediaField
               value={values.image ? [values.image] : []}
               onChange={(url) => {
                  update(IMAGE, url)
               }}
               onRemove={() => {
                  update(IMAGE, '')
               }}
            />
         </div>
         <label className="block space-y-1">
            <span>{runtimeT('textLine198')}</span>
            <ControlTextarea
               required
               maxLength={500}
               className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm min-h-20"
               value={values.description}
               onChange={(event) => {
                  update(DESCRIPTION, event.target.value)
               }}
            />
         </label>
         <label className="block space-y-1">
            <span>{runtimeT('textLine210')}</span>
            <ControlTextarea
               required
               maxLength={100_000}
               className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm min-h-80 font-mono"
               dir="auto"
               value={values.content}
               onChange={(event) => {
                  update(CONTENT, event.target.value)
               }}
            />
         </label>
         <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
               <span>{runtimeT('textLine224')}</span>
               <ControlTextarea
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm min-h-24"
                  value={values.categories.join('\n')}
                  onChange={(event) => {
                     update(
                        CATEGORIES,
                        event.target.value
                           .split('\n')
                           .map((item) => item.trim())
                           .filter(Boolean)
                     )
                  }}
               />
            </label>
            <label className="block space-y-1">
               <span>{runtimeT('textLine240')}</span>
               <ControlTextarea
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm min-h-24"
                  value={values.keywords.join('\n')}
                  onChange={(event) => {
                     update(
                        KEYWORDS,
                        event.target.value
                           .split('\n')
                           .map((item) => item.trim())
                           .filter(Boolean)
                     )
                  }}
               />
            </label>
         </div>
         <label className="block space-y-1">
            <span>{runtimeT('textLine257')}</span>
            <SelectField
               required
               className={fieldClass}
               value={values.authorId}
               onChange={(event) => {
                  update(AUTHOR_ID, event.target.value)
               }}
            >
               <option value="">{runtimeT('textLine266')}</option>
               {authors.map((author) => (
                  <option key={author.id} value={author.id}>
                     {author.name || author.email}
                  </option>
               ))}
            </SelectField>
            {authors.length === 0 ? (
               <span className="text-sm text-destructive">
                  {runtimeT('textLine274')}
               </span>
            ) : null}
         </label>
         <label className="block space-y-1">
            <span>{runtimeT('textLine281')}</span>
            <ControlInput
               className={fieldClass}
               type="datetime-local"
               value={scheduledAt}
               onChange={(event) => {
                  setScheduledAt(event.target.value)
               }}
            />
            <span className="text-xs text-muted-foreground">
               {runtimeT('textLine290')}
            </span>
         </label>
         <label className="flex items-center gap-2">
            <ControlInput
               type="checkbox"
               checked={values.isPublished}
               onChange={(event) => {
                  update(IS_PUBLISHED, event.target.checked)
               }}
            />
            {runtimeT('textLine301')}
         </label>
         {error ? (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         ) : null}
         <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || authors.length === 0}>
               {busy
                  ? runtimeT('messageLine311')
                  : runtimeT('messageLine311_2')}
            </Button>
            <Button
               type="button"
               variant="outline"
               onClick={() => {
                  router.push(ADMIN_BLOGS)
               }}
            >
               {runtimeT('textLine319')}
            </Button>
            {editing ? (
               <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                     setConfirmDelete(true)
                  }}
               >
                  {runtimeT('textLine330')}
               </Button>
            ) : null}
         </div>
         <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={t('delete')}
            description={t('deleteConfirm')}
            confirmLabel={t('delete')}
            loading={busy}
            onConfirm={() => {
               setConfirmDelete(false)
               void remove()
            }}
         />
      </form>
   )
}

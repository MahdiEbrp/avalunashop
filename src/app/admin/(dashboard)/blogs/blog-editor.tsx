'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { MediaField } from '@/components/admin/shared/media-field'
import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { SelectField } from '@/components/ui/select-field'
import { slugify } from '@/lib/slugify'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { type SyntheticEvent, useState } from 'react'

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
   return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16)
}

export function BlogEditor({
   initial,
   authors,
}: Readonly<{
   initial: BlogEditorValues | null
   authors: BlogAuthorOption[]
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
         authorId: authors[0]?.id ?? '',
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
            setError('زمان انتشار معتبر نیست.')
            setBusy(false)
            return
         }
         publishedAt = parsed.toISOString()
      }
      try {
         const response = await fetch(
            editing
               ? `/api/admin/blogs/${encodeURIComponent(initial.slug)}`
               : '/api/admin/blogs',
            {
               method: editing ? 'PATCH' : 'POST',
               headers: { 'content-type': 'application/json' },
               cache: FETCH_CACHE_NO_STORE,
               body: JSON.stringify({ ...values, slug, publishedAt }),
            }
         )
         if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
               message?: string
            } | null
            let message = 'ذخیرهٔ مقاله انجام نشد. دوباره تلاش کنید.'
            if (payload?.message === 'BLOG_SLUG_TAKEN')
               message = 'این نشانی قبلاً استفاده شده است.'
            else if (payload?.message === 'INVALID_BLOG')
               message = 'اطلاعات مقاله معتبر نیست؛ فیلدها را بررسی کنید.'
            setError(message)
            return
         }
         router.push('/admin/blogs')
         router.refresh()
      } catch {
         setError('ارتباط با سرور برقرار نشد.')
      } finally {
         setBusy(false)
      }
   }

   async function remove() {
      if (!initial) return
      setBusy(true)
      try {
         const response = await fetch(
            `/api/admin/blogs/${encodeURIComponent(initial.slug)}`,
            { method: 'DELETE', cache: FETCH_CACHE_NO_STORE }
         )
         if (!response.ok) throw new Error('DELETE_FAILED')
         router.push('/admin/blogs')
         router.refresh()
      } catch {
         setError('حذف مقاله انجام نشد.')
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
            <span>عنوان مقاله</span>
            <ControlInput
               required
               maxLength={200}
               className={fieldClass}
               value={values.title}
               onChange={(event) => {
                  update('title', event.target.value)
               }}
            />
         </label>
         <label className="block space-y-1">
            <span>نشانی مقاله</span>
            <ControlInput
               maxLength={160}
               className={fieldClass}
               dir="ltr"
               value={values.slug}
               onChange={(event) => {
                  update('slug', slugify(event.target.value))
               }}
               placeholder={slugify(values.title)}
            />
            <span className="text-xs text-muted-foreground">
               اگر خالی بماند، از عنوان ساخته می‌شود.
            </span>
         </label>
         <div className="space-y-2">
            <span className="text-sm font-medium">تصویر جلد</span>
            <MediaField
               value={values.image ? [values.image] : []}
               onChange={(url) => {
                  update('image', url)
               }}
               onRemove={() => {
                  update('image', '')
               }}
            />
         </div>
         <label className="block space-y-1">
            <span>خلاصه</span>
            <ControlTextarea
               required
               maxLength={500}
               className={`${fieldClass} min-h-20`}
               value={values.description}
               onChange={(event) => {
                  update('description', event.target.value)
               }}
            />
         </label>
         <label className="block space-y-1">
            <span>متن مقاله (MDX امن)</span>
            <ControlTextarea
               required
               maxLength={100_000}
               className={`${fieldClass} min-h-80 font-mono`}
               dir="auto"
               value={values.content}
               onChange={(event) => {
                  update('content', event.target.value)
               }}
            />
         </label>
         <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
               <span>دسته‌بندی‌ها (هر مورد در یک خط)</span>
               <ControlTextarea
                  className={`${fieldClass} min-h-24`}
                  value={values.categories.join('\n')}
                  onChange={(event) => {
                     update(
                        'categories',
                        event.target.value
                           .split('\n')
                           .map((item) => item.trim())
                           .filter(Boolean)
                     )
                  }}
               />
            </label>
            <label className="block space-y-1">
               <span>کلیدواژه‌ها (هر مورد در یک خط)</span>
               <ControlTextarea
                  className={`${fieldClass} min-h-24`}
                  value={values.keywords.join('\n')}
                  onChange={(event) => {
                     update(
                        'keywords',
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
            <span>نویسنده</span>
            <SelectField
               required
               className={fieldClass}
               value={values.authorId}
               onChange={(event) => {
                  update('authorId', event.target.value)
               }}
            >
               <option value="">نویسنده را انتخاب کنید</option>
               {authors.map((author) => (
                  <option key={author.id} value={author.id}>
                     {author.name || author.email}
                  </option>
               ))}
            </SelectField>
            {authors.length === 0 ? (
               <span className="text-sm text-destructive">
                  برای ایجاد مقاله، ابتدا باید نویسنده‌ای در سامانه وجود داشته
                  باشد.
               </span>
            ) : null}
         </label>
         <label className="block space-y-1">
            <span>زمان انتشار (اختیاری)</span>
            <ControlInput
               className={fieldClass}
               type="datetime-local"
               value={scheduledAt}
               onChange={(event) => {
                  setScheduledAt(event.target.value)
               }}
            />
            <span className="text-xs text-muted-foreground">
               اگر زمان آینده باشد، مقاله تا آن زمان از فروشگاه پنهان می‌ماند.
            </span>
         </label>
         <label className="flex items-center gap-2">
            <ControlInput
               type="checkbox"
               checked={values.isPublished}
               onChange={(event) => {
                  update('isPublished', event.target.checked)
               }}
            />
            انتشار مقاله (برداشتن تیک، آن را به پیش‌نویس تبدیل می‌کند)
         </label>
         {error ? (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         ) : null}
         <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || authors.length === 0}>
               {busy ? 'در حال ذخیره…' : 'ذخیرهٔ مقاله'}
            </Button>
            <Button
               type="button"
               variant="outline"
               onClick={() => {
                  router.push('/admin/blogs')
               }}
            >
               بازگشت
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
                  حذف مقاله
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

'use client'

import { Button } from '@/components/ui/button'
import { ButtonBase } from '@/components/ui/button-base'
import { Loader } from '@/components/ui/loader'
import { Textarea } from '@/components/ui/textarea'
import { useHelpfulVotes } from '@/hooks/use-helpful-votes'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { ReviewFilter, ReviewSort } from '@/types/product'
import {
   CheckCircle2Icon,
   MessageSquareIcon,
   StarIcon,
   ThumbsUpIcon,
   Trash2Icon,
} from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useFormatter,
   useTranslations,
} from 'next-intl'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { toast } from 'react-hot-toast'

import { RatingStars } from './rating-stars'

const PAIR_COUNT = 2
const TRIPLE_COUNT = 3
const CONST_STARS_AS_CONST_4 = 4
const CONST_STARS_AS_CONST_5 = 5
const STRING_FILTER_ALL = 'all' as const
const NEWEST = 'newest' as const
const PERCENT_SCALE = 100
const OLDEST = 'oldest' as const
const LOADING = 'loading' as const
const ERROR = 'error' as const
const READY = 'ready' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const MEDIUM = 'medium' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_product_user_reviews_section' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface ReviewView {
   id: string
   rating: number
   text: string
   createdAt: string
   user: { name: string | null } | null
}

interface ReviewSummary {
   count: number
   averageRating: number
}

type LoadState = 'loading' | 'ready' | 'error'

const STARS = [
   1,
   PAIR_COUNT,
   TRIPLE_COUNT,
   CONST_STARS_AS_CONST_4,
   CONST_STARS_AS_CONST_5,
] as const

const faNumber = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE, {
   useGrouping: false,
})

const STATUS_ERROR_KEYS: Partial<
   Record<
      number,
      'errLoginRequired' | 'errVerifiedPurchase' | 'errAlreadyReviewed'
   >
> = {
   401: 'errLoginRequired',
   403: 'errVerifiedPurchase',
   409: 'errAlreadyReviewed',
}

/**
 * «دیدگاه کاربران» — Digikala-style reviews with rating histogram, filter
 * chips, sort, helpful votes (persisted per browser) and the purchase-verified
 * composer. Same API as before; presentation reworked.
 */

const FILTER_RATINGS: Record<Exclude<ReviewFilter, 'all'>, number> = {
   five: 5,
   four: 4,
   three: 3,
   two: 2,
   one: 1,
}

function computeDistribution(list: ReviewView[]) {
   const buckets = [0, 0, 0, 0, 0]
   for (const review of list) {
      const star = Math.min(
         CONST_STARS_AS_CONST_5,
         Math.max(1, Math.trunc(review.rating))
      )
      buckets[star - 1] += 1
   }
   return buckets
}

function computeVisibleReviews(
   list: ReviewView[],
   filter: ReviewFilter,
   sort: ReviewSort
) {
   const filtered =
      filter === STRING_FILTER_ALL
         ? list
         : list.filter((review) => review.rating === FILTER_RATINGS[filter])
   const sign = sort === NEWEST ? -1 : 1
   return filtered.toSorted(
      (a, b) =>
         sign *
         (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
   )
}

function ReviewsSummarySection({
   averageLabel,
   averageRating,
   summaryText,
   distribution,
   maxBucket,
}: Readonly<{
   averageLabel: string
   averageRating: number
   summaryText: string
   distribution: number[]
   maxBucket: number
}>) {
   return (
      <div className="mt-4 grid gap-4 border-b border-border pb-4 md:grid-cols-[auto_1fr] md:gap-10">
         <div className="flex flex-col items-center justify-center gap-1 md:min-w-32">
            <span className="text-4xl font-black tabular-nums text-foreground">
               {averageLabel}
            </span>
            <RatingStars average={averageRating} size="sm" />
            <span className="text-2xs text-muted-foreground">
               {summaryText}
            </span>
         </div>
         <div className="flex flex-col justify-center gap-1" aria-hidden="true">
            {[
               CONST_STARS_AS_CONST_5,
               CONST_STARS_AS_CONST_4,
               TRIPLE_COUNT,
               PAIR_COUNT,
               1,
            ].map((star) => {
               const amount = distribution[star - 1]
               const formatAmountMaxBucketPERCENTSCALELine156 = () => {
                  const formatted =
                     `${(amount / maxBucket) * PERCENT_SCALE}%` as const
                  return formatted
               }
               return (
                  <div key={star} className="flex items-center gap-2">
                     <span className="w-3 text-center text-2xs tabular-nums text-muted-foreground">
                        {faNumber.format(star)}
                     </span>
                     <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div
                           className="h-full w-(--rating) rounded-full bg-warning transition-all"
                           style={
                              {
                                 '--rating':
                                    formatAmountMaxBucketPERCENTSCALELine156(),
                              } as CSSProperties
                           }
                        />
                     </div>
                     <span className="w-6 text-xs tabular-nums text-muted-foreground">
                        {faNumber.format(amount)}
                     </span>
                  </div>
               )
            })}
         </div>
      </div>
   )
}

function ReviewsFilterBar({
   filter,
   sort,
   chips,
   onFilterChange,
   onSortChange,
   filterGroupLabel,
   sortGroupLabel,
   sortNewestLabel,
   sortOldestLabel,
}: Readonly<{
   filter: ReviewFilter
   sort: ReviewSort
   chips: { id: ReviewFilter; label: string }[]
   onFilterChange: (next: ReviewFilter) => void
   onSortChange: (next: ReviewSort) => void
   filterGroupLabel: string
   sortGroupLabel: string
   sortNewestLabel: string
   sortOldestLabel: string
}>) {
   return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
         <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={filterGroupLabel}
         >
            {chips.map((chip) => (
               <ButtonBase
                  key={chip.id}
                  type="button"
                  aria-pressed={filter === chip.id}
                  onClick={() => {
                     onFilterChange(chip.id)
                  }}
                  className={cn(
                     'h-8 rounded-full border px-3 text-2xs font-medium transition',
                     filter === chip.id
                        ? 'border-digikala bg-digikala-soft text-digikala'
                        : 'border-border bg-card text-muted-foreground hover:border-digikala/50 hover:text-digikala'
                  )}
               >
                  {chip.label}
               </ButtonBase>
            ))}
         </div>
         <div
            className="flex items-center gap-1 text-2xs"
            role="group"
            aria-label={sortGroupLabel}
         >
            {([NEWEST, OLDEST] as const).map((option) => (
               <ButtonBase
                  key={option}
                  type="button"
                  aria-pressed={sort === option}
                  onClick={() => {
                     onSortChange(option)
                  }}
                  className={cn(
                     'h-8 rounded-full px-3 font-medium transition',
                     sort === option
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                  )}
               >
                  {option === NEWEST ? sortNewestLabel : sortOldestLabel}
               </ButtonBase>
            ))}
         </div>
      </div>
   )
}

export function UserReviewsSection({
   productId,
}: Readonly<{ productId: string }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.reviews)
   const format = useFormatter()
   const { authenticated } = useAuthenticated()
   const { voted, toggle } = useHelpfulVotes()

   const [reviews, setReviews] = useState<ReviewView[]>([])
   const [summary, setSummary] = useState<ReviewSummary>({
      count: 0,
      averageRating: 0,
   })
   const [state, setState] = useState<LoadState>(LOADING)
   const [filter, setFilter] = useState<ReviewFilter>(STRING_FILTER_ALL)
   const [sort, setSort] = useState<ReviewSort>(NEWEST)
   const [rating, setRating] = useState(CONST_STARS_AS_CONST_5)
   const [text, setText] = useState('')
   const [submitting, setSubmitting] = useState(false)
   const [error, setError] = useState('')

   const load = useCallback(async () => {
      setState(LOADING)
      try {
         const formatApiProductsLine272 = () => {
            const formatted =
               `/api/products/${encodeURIComponent(productId)}/reviews` as const
            return formatted
         }
         const response = await fetch(formatApiProductsLine272(), {
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            setState(ERROR)
            return
         }
         const body = (await response.json()) as {
            reviews: ReviewView[]
            summary: ReviewSummary
         }
         setReviews(body.reviews ?? [])
         setSummary({
            count: body.summary?.count ?? 0,
            averageRating: body.summary?.averageRating ?? 0,
         })
         setState(READY)
      } catch {
         setState(ERROR)
      }
   }, [productId])

   useEffect(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch; `load` owns its state machine
      void load()
   }, [load])

   async function submitReview() {
      setSubmitting(true)
      setError('')
      try {
         const formatApiProductsLine304 =
            `/api/products/${encodeURIComponent(productId)}/reviews` as const
         const response = await fetch(formatApiProductsLine304, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ rating, text: text.trim() }),
         })
         const statusError = STATUS_ERROR_KEYS[response.status]
         if (statusError !== undefined) {
            setError(t(statusError))
            return
         }
         if (!response.ok) {
            setError(t('errSubmitFailed'))
            return
         }

         setText('')
         setRating(CONST_STARS_AS_CONST_5)
         toast.success(t('submitted'))
         await load()
      } catch {
         setError(t('errSubmitFailed'))
      } finally {
         setSubmitting(false)
      }
   }

   async function deleteReview() {
      try {
         const formatApiProductsLine335 =
            `/api/products/${encodeURIComponent(productId)}/reviews` as const
         const response = await fetch(formatApiProductsLine335, {
            method: HTTP_DELETE_METHOD,
         })
         if (!response.ok) {
            toast.error(t('errDeleteFailed'))
            return
         }
         toast.success(t('deleted'))
         await load()
      } catch {
         toast.error(t('errDeleteFailed'))
      }
   }

   const distribution = useMemo(() => computeDistribution(reviews), [reviews])

   const visibleReviews = useMemo(
      () => computeVisibleReviews(reviews, filter, sort),
      [reviews, filter, sort]
   )

   const averageLabel = format.number(summary.averageRating, {
      maximumFractionDigits: 1,
   })
   const maxBucket = Math.max(1, ...distribution)

   const filterChips: { id: ReviewFilter; label: string }[] = [
      { id: 'all', label: t('filterAll') },
      { id: 'five', label: t('filterFive') },
      { id: 'four', label: t('filterFour') },
      { id: 'three', label: t('filterThree') },
      { id: 'two', label: t('filterTwo') },
      { id: 'one', label: t('filterOne') },
   ]

   return (
      <section
         id="reviews"
         aria-label={t('heading')}
         className="scroll-mt-28 rounded-2xl border border-border bg-card p-4 md:p-6"
      >
         <h2 className="flex items-center gap-2 text-sm font-bold text-foreground md:text-base">
            <MessageSquareIcon
               className="h-5 w-5 text-digikala"
               aria-hidden="true"
            />
            {t('heading')}
         </h2>

         {/* Summary + histogram, then filter chips + sort (both gated on a non-empty loaded list) */}
         {state === READY && reviews.length > 0 ? (
            <>
               <ReviewsSummarySection
                  averageLabel={averageLabel}
                  averageRating={summary.averageRating}
                  summaryText={t('summary', {
                     count: summary.count,
                     average: averageLabel,
                  })}
                  distribution={distribution}
                  maxBucket={maxBucket}
               />
               <ReviewsFilterBar
                  filter={filter}
                  sort={sort}
                  chips={filterChips}
                  onFilterChange={setFilter}
                  onSortChange={setSort}
                  filterGroupLabel={t('filterAll')}
                  sortGroupLabel={t('sortLabel')}
                  sortNewestLabel={t('sortNewest')}
                  sortOldestLabel={t('sortOldest')}
               />
            </>
         ) : null}

         {state === LOADING ? (
            <div className="flex min-h-24 items-center justify-center">
               <Loader />
            </div>
         ) : null}

         {state === ERROR ? (
            <div className="mt-4 space-y-3 rounded-lg border border-dashed border-border p-4 text-center">
               <p className="text-sm">{t('loadFailed')}</p>
               <Button
                  variant="outline"
                  onClick={() => {
                     void load()
                  }}
               >
                  {t('retry')}
               </Button>
            </div>
         ) : null}

         {state === READY && reviews.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
               {t('empty')}
            </p>
         ) : null}

         {state === READY &&
         reviews.length > 0 &&
         visibleReviews.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
               {t('noMatch')}
            </p>
         ) : null}

         {/* Review list */}
         {state === READY && visibleReviews.length > 0 ? (
            <ul className="mt-4 flex flex-col gap-3">
               {visibleReviews.map((review) => (
                  <li
                     key={review.id}
                     className="rounded-xl border border-border/70 p-3 text-sm"
                  >
                     <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                           <span
                              aria-hidden="true"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-bold text-muted-foreground"
                           >
                              {(review.user?.name ?? runtimeT('messageLine436'))
                                 .trim()
                                 .slice(0, 1)}
                           </span>
                           <span className="text-xs font-semibold">
                              {review.user?.name ?? t('anonymousReviewer')}
                           </span>
                           <span
                              className="flex items-center gap-0.5"
                              aria-label={t('ratingAria', {
                                 rating: review.rating,
                              })}
                           >
                              {STARS.map((star) => (
                                 <StarIcon
                                    key={star}
                                    aria-hidden="true"
                                    className={cn(
                                       'h-3.5 w-3.5',
                                       star <= review.rating
                                          ? 'fill-warning text-warning'
                                          : 'text-muted-foreground/30'
                                    )}
                                 />
                              ))}
                           </span>
                           <CheckCircle2Icon
                              aria-hidden="true"
                              className="h-3.5 w-3.5 text-success"
                           />
                        </div>
                        <span className="text-xs text-muted-foreground">
                           {format.dateTime(new Date(review.createdAt), {
                              dateStyle: MEDIUM,
                           })}
                        </span>
                     </div>
                     <p className="mt-2 whitespace-pre-line leading-7 text-foreground">
                        {review.text}
                     </p>
                     <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                        <ButtonBase
                           type="button"
                           aria-pressed={voted.has(review.id)}
                           onClick={() => {
                              toggle(review.id)
                           }}
                           className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-2xs font-medium transition',
                              voted.has(review.id)
                                 ? 'border-digikala bg-digikala-soft text-digikala'
                                 : 'border-border text-muted-foreground hover:border-digikala/50 hover:text-digikala'
                           )}
                        >
                           <ThumbsUpIcon
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                           />
                           {voted.has(review.id)
                              ? t('helpfulThanks')
                              : t('helpful')}
                        </ButtonBase>
                        {authenticated ? (
                           <ButtonBase
                              type="button"
                              onClick={() => void deleteReview()}
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition hover:text-crimson"
                           >
                              <Trash2Icon
                                 className="h-3.5 w-3.5"
                                 aria-hidden="true"
                              />
                              {t('deleteMine')}
                           </ButtonBase>
                        ) : null}
                     </div>
                  </li>
               ))}
            </ul>
         ) : null}

         {/* Composer */}
         {authenticated ? (
            <div className="mt-4 rounded-xl border border-border bg-secondary/40 p-3">
               <span className="mb-2 block text-xs font-bold text-foreground">
                  {t('ratingLabel')}
               </span>
               <div
                  className="flex items-center gap-1"
                  role="radiogroup"
                  aria-label={t('ratingLabel')}
               >
                  {STARS.map((star) => (
                     <ButtonBase
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={rating === star}
                        aria-label={t('setRatingAria', { rating: star })}
                        onClick={() => {
                           setRating(star)
                        }}
                        className="rounded-md p-1 transition hover:scale-110"
                     >
                        <StarIcon
                           aria-hidden="true"
                           className={cn(
                              'h-6 w-6',
                              star <= rating
                                 ? 'fill-warning text-warning'
                                 : 'text-muted-foreground/40'
                           )}
                        />
                     </ButtonBase>
                  ))}
               </div>
               <Textarea
                  className="mt-2"
                  rows={3}
                  value={text}
                  maxLength={1000}
                  placeholder={t('textPlaceholder')}
                  aria-label={t('textLabel')}
                  onChange={(event) => {
                     setText(event.target.value)
                  }}
               />
               <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                     {t('verifiedPurchaseHint')}
                  </p>
                  <Button
                     size="sm"
                     disabled={submitting || text.trim().length < TRIPLE_COUNT}
                     onClick={() => void submitReview()}
                  >
                     {submitting ? t('submitting') : t('submit')}
                  </Button>
               </div>
               {error ? (
                  <p
                     role="alert"
                     className="mt-2 text-xs font-semibold text-crimson"
                  >
                     {error}
                  </p>
               ) : null}
            </div>
         ) : (
            <p className="mt-4 rounded-xl border border-border bg-secondary/40 p-3 text-center text-xs text-muted-foreground">
               {t('loginToReview')}
            </p>
         )}
      </section>
   )
}

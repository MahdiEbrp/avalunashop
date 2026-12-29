import { toLatinDigits } from '@/lib/digits'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PERSIAN_REGION_LOCALE = 'fa-IR' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_search' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Persian-aware catalogue search.
 *
 * PostgreSQL's `ILIKE` (what Prisma's `mode: 'insensitive'` compiles to) only
 * folds ASCII case. It cannot know that `كيف` and `کیف` are the same word, that
 * `ی` and `ي` are the same letter, or that `می‌رود` and `میرود` are the same
 * lookup — so a shopper typing on an Arabic keyboard found nothing.
 *
 * The stored text is left exactly as the admin wrote it; instead the *query* is
 * expanded into the handful of spellings it can have. Two letters and one ZWNJ
 * position give at most a few variants, which is both cheap and predictable.
 */

/** Arabic letter → every way Iranians spell the same letter. */
const LETTER_GROUPS: readonly (readonly string[])[] = [
   [
      runtimeT('messageLine18'),
      runtimeT('messageLine18_2'),
      runtimeT('messageLine18_3'),
   ],
   [runtimeT('messageLine19'), runtimeT('messageLine19_2')],
   [
      runtimeT('messageLine20'),
      runtimeT('messageLine20_2'),
      runtimeT('messageLine20_3'),
   ],
   [
      runtimeT('messageLine21'),
      runtimeT('messageLine21_2'),
      runtimeT('messageLine21_3'),
      runtimeT('messageLine21_4'),
      runtimeT('messageLine21_5'),
   ],
   [runtimeT('messageLine22'), runtimeT('messageLine22_2')],
]

/** ZWNJ (U+200C) is invisible and typed by half of all Persian keyboards. */
const ZWNJ = '\u200C'

/** Keep a pathological query from turning into a Cartesian explosion. */
export const MAX_SEARCH_VARIANTS = 16

/** Normalize digits, tatweel, whitespace and diacritics without dropping words. */
export function normalizeSearchInput(raw: string): string {
   return toLatinDigits(raw)
      .replaceAll(runtimeT('toLatinDigits_raw_replaceAllLine34'), '')
      .replaceAll(/[\u064B-\u0652]/g, '')
      .replaceAll(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase(PERSIAN_REGION_LOCALE)
}

/**
 * Every spelling of `query` worth asking the database about, normalized and
 * de-duplicated. The plain query is always first, so the common case stays one
 * clause on the index.
 */
export function searchVariants(raw: string): string[] {
   const base = normalizeSearchInput(raw)
   /* Callers only build variants for a non-empty query; the guard keeps the
      function safe on its own. */
   /* v8 ignore next */
   if (base === '') return []

   /* ZWNJ first: `می‌رود` → `میرود`, and both are searched. */
   const spellings = new Set<string>([base, base.replaceAll(ZWNJ, '')])
   let variants = [...spellings]

   for (const group of LETTER_GROUPS) {
      variants = variants.flatMap((variant) => {
         const present = group.filter((letter) => variant.includes(letter))
         if (present.length === 0) return [variant]

         return present.flatMap((letter) =>
            group.map((replacement) =>
               replacement === letter
                  ? variant
                  : variant.replaceAll(letter, replacement)
            )
         )
      })

      if (variants.length >= MAX_SEARCH_VARIANTS) break
   }

   /* Space and ZWNJ are interchangeable on Persian keyboards, so «می رود»
      must find «می‌رود» and the other way round. Applied after the letter
      expansion so the letter spellings are never crowded out. */
   const spaced = variants.flatMap((variant) => [
      variant,
      variant.replaceAll(ZWNJ, ' '),
      variant.replaceAll(' ', ZWNJ),
      variant.replaceAll(' ', ''),
   ])

   return [...new Set(spaced)].slice(0, MAX_SEARCH_VARIANTS)
}

import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import type { NotFoundExtras } from '@/lib/not-found-extras'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { categoryHref } from '@/lib/storefront-category-tree'
import {
   ArrowLeftIcon,
   CompassIcon,
   HomeIcon,
   NewspaperIcon,
   PhoneIcon,
   SearchIcon,
   ShoppingBagIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

const EMPTY_EXTRAS: NotFoundExtras = { categories: [], latestPost: null }

/**
 * The 404 recovery card, shared by the root not-found (unmatched URLs,
 * wrapped in `StorefrontShell` by hand) and the `(store)` not-found
 * (missing product/blog post, shell supplied by the layout). Presentational
 * only: the caller loads the optional category/post extras, so an empty
 * catalogue simply renders search plus the static quick links.
 */
export function NotFoundContent({
   extras = EMPTY_EXTRAS,
}: Readonly<{ extras?: NotFoundExtras }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.notFound)
   const { categories, latestPost } = extras

   const quickLinks = [
      { href: '/', label: t('home'), Icon: HomeIcon },
      { href: '/products', label: t('allProducts'), Icon: ShoppingBagIcon },
      { href: '/blog', label: t('magazine'), Icon: NewspaperIcon },
      { href: '/contact', label: t('contact'), Icon: PhoneIcon },
   ]

   return (
      <section className="mx-auto w-full max-w-3xl py-8 sm:py-14">
         <div className="rounded-3xl bg-card px-5 py-10 text-center shadow-sm sm:px-10 sm:py-14">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft text-brand">
               <CompassIcon className="h-10 w-10" aria-hidden />
            </div>
            <p className="mt-6 text-sm font-bold text-brand">{t('code')}</p>
            <h1 className="mt-2 text-3xl font-black tracking-normal sm:text-4xl">
               {t('title')}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-8 text-muted-foreground sm:text-base sm:leading-8">
               {t('description')}
            </p>

            {/* Plain GET form: works without JavaScript and lands on the
                same `/products?q=` search the header search bar uses. The
                field carries no border or focus ring; the distinct token
                background deepens on focus instead. */}
            <form
               action="/products"
               method="get"
               role="search"
               className="mx-auto mt-8 flex max-w-xl items-center gap-2 rounded-2xl bg-secondary p-2 transition focus-within:bg-accent"
            >
               <SearchIcon
                  className="ms-2 h-5 w-5 shrink-0 text-muted-foreground"
                  aria-hidden
               />
               <label htmlFor="not-found-search" className="sr-only">
                  {t('searchLabel')}
               </label>
               <ControlInput
                  id="not-found-search"
                  name="q"
                  type="search"
                  autoComplete="off"
                  placeholder={t('searchPlaceholder')}
                  className="h-11 min-w-0 flex-1 border-0 bg-transparent px-1 text-base shadow-none outline-none placeholder:text-muted-foreground focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden"
               />
               <Button type="submit" size="lg" className="h-11 shrink-0">
                  {t('searchButton')}
               </Button>
            </form>

            <nav aria-label={t('quickLinksLabel')} className="mt-8">
               <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {quickLinks.map(({ href, label, Icon }) => (
                     <li key={href}>
                        <Link
                           href={href}
                           className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-secondary px-3 py-4 text-sm font-semibold transition hover:bg-accent hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                           <span className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-brand shadow-sm">
                              <Icon className="h-5 w-5" aria-hidden />
                           </span>
                           {label}
                        </Link>
                     </li>
                  ))}
               </ul>
            </nav>

            {categories.length > 0 ? (
               <div className="mt-10 text-start">
                  <h2 className="text-base font-bold">
                     {t('categoriesHeading')}
                  </h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                     {categories.map((category) => (
                        <li key={category.id}>
                           <Link
                              href={categoryHref(category.id)}
                              className="inline-flex h-11 items-center rounded-full bg-secondary px-4 text-sm font-medium transition hover:bg-accent hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                           >
                              {category.title}
                           </Link>
                        </li>
                     ))}
                  </ul>
               </div>
            ) : null}

            {latestPost ? (
               <div className="mt-10 text-start">
                  <h2 className="text-base font-bold">
                     {t('latestPostHeading')}
                  </h2>
                  <Link
                     href={`/blog/${latestPost.slug}`}
                     className="mt-3 flex min-h-16 items-center gap-3 rounded-2xl bg-secondary p-4 transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                     <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-brand shadow-sm">
                        <NewspaperIcon className="h-5 w-5" aria-hidden />
                     </span>
                     <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">
                           {latestPost.title}
                        </span>
                        <span className="mt-1 flex items-center gap-1 text-sm font-medium text-brand">
                           {t('readPost')}
                           <ArrowLeftIcon className="h-4 w-4" aria-hidden />
                        </span>
                     </span>
                  </Link>
               </div>
            ) : null}
         </div>
      </section>
   )
}

import { ContentProvider } from '@/components/content/content-provider'
import { AppInstallBanner } from '@/components/layout/app-install-banner'
import { BackToTopButton } from '@/components/layout/back-to-top-button'
import Footer from '@/components/layout/footer'
import Header from '@/components/layout/header'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { MobileCategoryDrawer } from '@/components/layout/mobile-category-drawer'
import { PromoTopBanner } from '@/components/layout/promo-top-banner'
import config from '@/config/site'
import { applyCategoryMenu } from '@/lib/category-menu'
import { getCategoryMenuSettings } from '@/lib/category-menu-settings'
import { getCategoryPreviewProducts } from '@/lib/category-preview-products'
import { requireInstallation } from '@/lib/install-guard'
import { getStorefrontCategories } from '@/lib/storefront-categories'
import { storefrontCategoryTree } from '@/lib/storefront-category-tree'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getStorefrontContent } from '@/lib/storefront-content'
import { storefrontStructuredData } from '@/lib/storefront-structured-data'
import hardcodeMessages from '@/message/fa.json'
import { CartContextProvider } from '@/state/Cart'
import { MobileMenuProvider } from '@/state/MobileMenu'
import { UserContextProvider } from '@/state/User'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const SCRIPT_LESS_THAN_ESCAPE = String.raw`\u003c`
const VALUE_ = '<' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.app_store_layout' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The storefront chrome: header/nav, footer, mobile nav and the providers
 * they need. Every storefront page is wrapped here through the `(store)`
 * layout, so this single guard makes a not-yet-installed deployment
 * unreachable on the storefront. The category rail for the mega menu /
 * drawer is fetched once per request, server-side.
 *
 * The root `not-found.tsx` renders this shell directly: an unmatched URL
 * never enters the `(store)` route group, so without it the 404 page would
 * be the one storefront screen with no header, menu or footer.
 */
export async function StorefrontShell({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   await requireInstallation()

   const [categories, contentDocument] = await Promise.all([
      getStorefrontCategories().catch(() => []),
      getStorefrontContent(),
   ])

   const menuTree = applyCategoryMenu(
      storefrontCategoryTree(categories),
      await getCategoryMenuSettings()
   )
   // Only genuine leaf roots show a product preview. Menu-hidden children do
   // not turn their parent into a catalog leaf.
   const parents = new Set(categories.map((category) => category.parentId))
   const leafIds = menuTree
      .filter((category) => !parents.has(category.id))
      .map((category) => category.id)
   const products = await getCategoryPreviewProducts(leafIds).catch(() => [])
   const addCategoryIcons = (items: typeof menuTree): typeof menuTree =>
      items.map((category) => ({
         ...category,
         iconName: contentDocument.content.categoryIcons[category.id],
         children: addCategoryIcons(category.children),
      }))
   const rail = addCategoryIcons(menuTree).map((category) => ({
      ...category,
      products: products
         .filter((product) => product.categoryId === category.id)
         .map(({ id, title }) => ({ id, title })),
   }))

   return (
      <ContentProvider document={contentDocument}>
         <UserContextProvider>
            <CartContextProvider>
               <MobileMenuProvider>
                  <script
                     type="application/ld+json"
                     dangerouslySetInnerHTML={{
                        __html: JSON.stringify(
                           storefrontStructuredData(
                              contentDocument,
                              config.url,
                              config.name
                           )
                        ).replaceAll(VALUE_, SCRIPT_LESS_THAN_ESCAPE),
                     }}
                  />
                  <a
                     href="#storefront-main"
                     className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:p-3 focus:text-primary-foreground"
                  >
                     {runtimeT('textLine83')}
                  </a>
                  <PromoTopBanner />
                  <AppInstallBanner />
                  <Header categories={rail} />
                  <MobileCategoryDrawer categories={rail} />
                  <main
                     id="storefront-main"
                     tabIndex={-1}
                     className="mx-auto w-full max-w-screen-2xl px-3 pb-20 pt-3 sm:px-5 md:px-6 md:pt-5 lg:px-10 lg:pb-0 xl:px-16 2xl:px-24"
                  >
                     {children}
                  </main>
                  <Footer />
                  <MobileBottomNav />
                  <BackToTopButton />
               </MobileMenuProvider>
            </CartContextProvider>
         </UserContextProvider>
      </ContentProvider>
   )
}

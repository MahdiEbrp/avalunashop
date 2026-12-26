import config from '@/config/site'
import messages from '@/message/fa.json'
import { ModalProvider } from '@/providers/modal-provider'
import { ThemeProvider } from '@/providers/theme-provider'
import { ToastProvider } from '@/providers/toast-provider'
import { CityProvider } from '@/state/City'
import { NextIntlClientProvider, createTranslator } from 'next-intl'
import { Baloo_Bhaijaan_2 } from 'next/font/google'
import Script from 'next/script'

import './globals.css'

const PERSIAN_LOCALE = 'fa' as const
const SITE = 'site' as const
const TITLE_DEFAULT = 'titleDefault' as const
const TITLE_TEMPLATE = 'titleTemplate' as const
const DESCRIPTION = 'description' as const
const KW_SHOP = 'kwShop' as const
const KW_WOMEN_ACCESSORIES = 'kwWomenAccessories' as const
const KW_JEWELRY = 'kwJewelry' as const
const KW_WOMEN_BAGS = 'kwWomenBags' as const
const KW_HAIR_ACCESSORIES = 'kwHairAccessories' as const
const NAME = 'name' as const

const baloo = Baloo_Bhaijaan_2({
   subsets: ['arabic', 'latin'],
   display: 'swap',
   variable: '--font-baloo',
})

const siteT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: SITE,
})

/* Browser chrome follows the same two grounds as `--background`
   (220 33% 97% / 222 25% 6% in globals.css). Without this the mobile URL bar
   stayed white over a dark page. It keys off the OS preference, so a forced
   in-app theme opposite to the OS keeps the OS chrome colour — the page
   itself is what next-themes controls. */
export const viewport = {
   themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#f5f7fa' },
      { media: '(prefers-color-scheme: dark)', color: '#0b0e13' },
   ],
}

export const metadata = {
   title: {
      default: siteT(TITLE_DEFAULT),
      template: siteT(TITLE_TEMPLATE),
   },
   description: siteT(DESCRIPTION),
   keywords: [
      siteT(KW_SHOP),
      siteT(KW_WOMEN_ACCESSORIES),
      siteT(KW_JEWELRY),
      siteT(KW_WOMEN_BAGS),
      siteT(KW_HAIR_ACCESSORIES),
   ],
   authors: [{ name: siteT(NAME), url: config.url }],
   creator: siteT(NAME),
   publisher: siteT(NAME),
   metadataBase: new URL(config.url),
}

export default function RootLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   const formatBalooVariableFontSansAntialiased =
      `${baloo.variable} font-sans antialiased` as const
   return (
      <html lang="fa" dir="rtl" suppressHydrationWarning>
         <head>
            <Script src="/api-mutation-hash.js" strategy="beforeInteractive" />
         </head>
         <body className={formatBalooVariableFontSansAntialiased}>
            <NextIntlClientProvider locale="fa" messages={messages}>
               {/* `enableSystem` must stay on: the picker offers «سیستم»,
                   and with it off next-themes resolves that choice to a
                   literal `system` class — no dark, no light, always the
                   light tokens while the menu claimed otherwise. The
                   default is `system` so a first visit follows the OS;
                   an explicit روشن/تیره choice persists in localStorage
                   (`theme`) and wins over the OS from then on. The
                   pre-paint script next-themes injects plus
                   `suppressHydrationWarning` on <html> is the FOUC guard. */}
               <ThemeProvider
                  attribute="class"
                  defaultTheme="system"
                  enableSystem
                  disableTransitionOnChange
               >
                  <ToastProvider />
                  <ModalProvider />
                  <CityProvider>{children}</CityProvider>
               </ThemeProvider>
            </NextIntlClientProvider>
         </body>
      </html>
   )
}

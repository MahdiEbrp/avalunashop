import config from '@/config/site'
import messages from '@/message/fa.json'
import { ModalProvider } from '@/providers/modal-provider'
import { ThemeProvider } from '@/providers/theme-provider'
import { ToastProvider } from '@/providers/toast-provider'
import { CityProvider } from '@/state/City'
import { NextIntlClientProvider, createTranslator } from 'next-intl'

import './globals.css'

const siteT = createTranslator({ locale: 'fa', messages, namespace: 'site' })

export const metadata = {
   title: {
      default: siteT('titleDefault'),
      template: siteT('titleTemplate'),
   },
   description: siteT('description'),
   keywords: [
      siteT('kwShop'),
      siteT('kwWomenAccessories'),
      siteT('kwJewelry'),
      siteT('kwWomenBags'),
      siteT('kwHairAccessories'),
   ],
   authors: [{ name: siteT('name'), url: config.url }],
   creator: siteT('name'),
   publisher: siteT('name'),
   metadataBase: new URL(config.url),
   openGraph: { images: ['/opengraph-image'] },
   twitter: { card: 'summary_large_image', images: ['/opengraph-image'] },
}

export default function RootLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   return (
      <html lang="fa" dir="rtl" suppressHydrationWarning>
         <body className="font-sans antialiased">
            <NextIntlClientProvider locale="fa" messages={messages}>
               <ThemeProvider
                  attribute="class"
                  defaultTheme="light"
                  enableSystem={false}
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

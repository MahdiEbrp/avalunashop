import { APP_VERSION } from '@/lib/app-version'
import { wizardGate } from '@/lib/install-guard'
import { MAIL_SETTING_ID } from '@/lib/mail-settings'
import prisma from '@/lib/prisma'
import messages from '@/message/fa.json'
import { type Metadata } from 'next'
import { createTranslator } from 'next-intl'
import { redirect } from 'next/navigation'

import { InstallWizard } from './components/install-wizard'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_INSTALL = 'install' as const
const CONTRACT_METATITLE = 'metaTitle' as const
const CONTRACT_METADESCRIPTION = 'metaDescription' as const
const CONTRACT_INSTALLED = 'installed' as const
const ROUTE_ADMIN_LOGIN_PATH = '/admin/login' as const
const CONTRACT_WIZARD = 'wizard' as const
const CONTRACT_SCHEMA_NOT_APPLIED = 'schema_not_applied' as const
const CONTRACT_DATABASE_UNREACHABLE = 'database_unreachable' as const

const installMetaT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_INSTALL,
})

export const metadata: Metadata = {
   title: installMetaT(CONTRACT_METATITLE),
   description: installMetaT(CONTRACT_METADESCRIPTION),
   /* Never index a setup screen, and never cache it. */
   robots: { index: false, follow: false },
}

/**
 * `/install`
 *
 * Public only for as long as the deployment is not installed: a completed
 * installation redirects to `/admin/login` here, and every install API repeats
 * the check on its own.
 */
export default async function InstallPage() {
   const gate = await wizardGate()

   if (gate.state === CONTRACT_INSTALLED) redirect(ROUTE_ADMIN_LOGIN_PATH)

   let mailPasswordStored = false
   if (gate.state === CONTRACT_WIZARD) {
      try {
         const stored = await prisma.mailSetting.findUnique({
            where: { id: MAIL_SETTING_ID },
            select: { passwordEncrypted: true },
         })
         mailPasswordStored = Boolean(stored?.passwordEncrypted)
      } catch {
         /* The wizard asks for the password; nothing else changes. */
         mailPasswordStored = false
      }

      return (
         <main className="min-h-screen bg-background">
            <InstallWizard
               unavailable={null}
               version={APP_VERSION}
               mailPasswordStored={mailPasswordStored}
            />
         </main>
      )
   }

   return (
      <main className="min-h-screen bg-background">
         <InstallWizard
            unavailable={
               gate.reason === CONTRACT_SCHEMA_NOT_APPLIED
                  ? CONTRACT_SCHEMA_NOT_APPLIED
                  : CONTRACT_DATABASE_UNREACHABLE
            }
            version={APP_VERSION}
            mailPasswordStored={false}
         />
      </main>
   )
}

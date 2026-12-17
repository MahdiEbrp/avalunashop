'use client'
import { type ContentDocument, defaultContent } from '@/lib/content-schema'
import { createContext, useContext } from 'react'

const ContentContext = createContext<ContentDocument>({
   revision: 'initial',
   content: defaultContent,
})
export function ContentProvider({
   document,
   children,
}: Readonly<{ document: ContentDocument; children: React.ReactNode }>) {
   return (
      <ContentContext.Provider value={document}>
         {children}
      </ContentContext.Provider>
   )
}
export const useStorefrontContent = () => useContext(ContentContext)

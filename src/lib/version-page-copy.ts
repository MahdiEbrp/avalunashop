import {
   type EditablePageId,
   type StorefrontContent,
} from '@/lib/content-schema'

function withoutUpdateDate<T extends { updatedAt: string | null }>({
   updatedAt: _updatedAt,
   ...value
}: T) {
   return value
}

export function versionPageCopy(
   content: StorefrontContent,
   previousContent: StorefrontContent
) {
   const pages = { ...content.pages }
   const changedPageIds: EditablePageId[] = []
   for (const pageId of Object.keys(pages) as EditablePageId[]) {
      const page = pages[pageId]
      if (!page) continue
      const previousPage = previousContent.pages[pageId]
      const changed =
         !previousPage ||
         JSON.stringify(withoutUpdateDate(page)) !==
            JSON.stringify(withoutUpdateDate(previousPage))
      if (changed) changedPageIds.push(pageId)
      pages[pageId] = {
         ...page,
         updatedAt: changed ? new Date().toISOString() : previousPage.updatedAt,
      }
   }
   return { content: { ...content, pages }, changedPageIds }
}

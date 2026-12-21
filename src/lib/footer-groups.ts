import {
   type ContentMenuItem,
   DEFAULT_FOOTER_LINK_GROUP_BY_HREF,
   type StorefrontContent,
   visibleMenu,
} from '@/lib/content-schema'

const FOOTER_MENU_REGION = 'footer'
const LEGACY_GROUP_PREFIX = 'legacy:'

export interface FooterColumn {
   id: string
   title: string
   links: ContentMenuItem[]
}

/** Resolve persisted IDs, legacy titles, and old ungrouped documents without
 * mutating the stored document. Unknown legacy names remain visible. */
export function groupFooterLinks(content: StorefrontContent): FooterColumn[] {
   const ordered = content.footerGroups.toSorted(
      (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)
   )
   const columns = new Map<string, FooterColumn>()
   const legacy = new Map<string, FooterColumn>()
   const firstVisible = ordered.find((group) => group.visible)

   for (const item of visibleMenu(content, FOOTER_MENU_REGION)) {
      const name = item.group.trim()
      let group =
         ordered.find((candidate) => candidate.id === name) ??
         ordered.find((candidate) => candidate.title === name)
      if (!name) {
         group =
            ordered.find(
               (candidate) =>
                  candidate.id === DEFAULT_FOOTER_LINK_GROUP_BY_HREF[item.href]
            ) ?? firstVisible
      }

      if (group) {
         // An explicitly hidden group never spills its links into a visible one.
         if (!group.visible) continue
         const column = columns.get(group.id) ?? {
            id: group.id,
            title: group.title,
            links: [],
         }
         column.links.push(item)
         columns.set(group.id, column)
      } else if (name) {
         // Preserve unknown free-text groups from older documents, even when
         // no configured group is visible. Prefix avoids collisions with IDs.
         const column = legacy.get(name) ?? {
            id: `${LEGACY_GROUP_PREFIX}${name}`,
            title: name,
            links: [],
         }
         column.links.push(item)
         legacy.set(name, column)
      }
   }
   return [
      ...ordered.flatMap((group) => {
         const column = columns.get(group.id)
         return column ? [column] : []
      }),
      ...legacy.values(),
   ]
}

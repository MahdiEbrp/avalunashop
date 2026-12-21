const CONTRACT_ANNOUNCEMENT = 'announcement' as const

export const CONTENT_TABS = [
   'announcement',
   'menus',
   'footer',
   'pages',
   'home',
   'contact',
] as const
export type ContentTab = (typeof CONTENT_TABS)[number]
export function contentTab(value: string | null | undefined): ContentTab {
   return CONTENT_TABS.find((tab) => tab === value) ?? CONTRACT_ANNOUNCEMENT
}

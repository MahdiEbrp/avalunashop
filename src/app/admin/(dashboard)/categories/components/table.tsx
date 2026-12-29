'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import type { CategorySort } from '@/lib/admin/categories'
import type { CategoryNode } from '@/lib/category-tree'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import {
   ChevronDownIcon,
   ChevronRightIcon,
   ChevronUpIcon,
   EyeIcon,
   FolderTreeIcon,
   PencilIcon,
   PlusIcon,
   SearchXIcon,
   Trash,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'
import { type CSSProperties, useState } from 'react'
import { toast } from 'react-hot-toast'

const LIMIT_1_25 = 1.25
const LIMIT_0_75 = 0.75
const LIMIT_1_75 = 1.75

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CATEGORIES = 'adminCategories' as const
const COMMON = 'common' as const
const TREE_PRODUCTS = 'treeProducts' as const
const ACTIVE_DISABLED = 'activeDisabled' as const
const ACTIVE_LABEL = 'activeLabel' as const
const STATUS_ACTIVE = 'statusActive' as const
const STATUS_INACTIVE = 'statusInactive' as const
const MOVE_UP = 'moveUp' as const
const MOVE_DOWN = 'moveDown' as const
const TREE_ADD_CHILD = 'treeAddChild' as const
const TREE_QUICK_EDIT = 'treeQuickEdit' as const
const VIEW_ACTION = 'viewAction' as const
const DELETE_2 = 'delete' as const
const TREE_COLLAPSE = 'treeCollapse' as const
const TREE_EXPAND = 'treeExpand' as const
const CATEGORIES_EMPTY_TITLE = 'categoriesEmptyTitle' as const
const CATEGORIES_FRESH_TITLE = 'categoriesFreshTitle' as const
const CATEGORIES_EMPTY_DESCRIPTION = 'categoriesEmptyDescription' as const
const CATEGORIES_FRESH_DESCRIPTION = 'categoriesFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const CATEGORIES_EMPTY_CLEAR = 'categoriesEmptyClear' as const
const DEFAULT = 'default' as const
const API_ADMIN_CATEGORIES_REORDER = '/api/admin/categories/reorder' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const REORDER_FAILED_TOAST = 'reorderFailedToast' as const
const ACTIVE_TOGGLE_FAILED_TOAST = 'activeToggleFailedToast' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const DELETE_FAILED_TOAST = 'deleteFailedToast' as const
const COL_TITLE = 'colTitle' as const
const COL_PRODUCTS = 'colProducts' as const
const COL_STATUS = 'colStatus' as const
const COL_ACTIONS = 'colActions' as const

const categoriesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CATEGORIES,
})
const commonT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

export interface CategoryTreeItem {
   id: string
   title: string
   description: string | null
   image: string | null
   parentId: string | null
   sortOrder: number
   isActive: boolean
   productCount: number
}

interface CategoryTableProps {
   tree: CategoryNode[]
   sort?: CategorySort
   hasActiveFilters?: boolean
   onQuickEdit: (node: CategoryNode) => void
   onAddChild: (parentId: string) => void
   onDeleted: () => void
   onChanged: () => void
}

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

function collectIds(nodes: CategoryNode[]): string[] {
   return nodes.flatMap((node) => [node.id, ...collectIds(node.children)])
}

function flattenVisible(
   nodes: CategoryNode[],
   expanded: Set<string>,
   depth = 0
): { node: CategoryNode; depth: number }[] {
   const rows: { node: CategoryNode; depth: number }[] = []
   for (const node of nodes) {
      rows.push({ node, depth })
      if (expanded.has(node.id)) {
         rows.push(...flattenVisible(node.children, expanded, depth + 1))
      }
   }
   return rows
}

interface RowHandlers {
   onReorder: (node: CategoryNode, offset: number) => void
   onDelete: (node: CategoryNode) => void
   onToggleActive: (node: CategoryNode, next: boolean) => void
   onQuickEdit: (node: CategoryNode) => void
   onAddChild: (node: CategoryNode) => void
}

interface RowProps extends RowHandlers {
   node: CategoryNode
   depth: number
   expanded: Set<string>
   toggle: (id: string) => void
   showReorder: boolean
}

function ProductCountBadge({ count }: Readonly<{ count: number }>) {
   return (
      <Badge variant="outline" className="shrink-0 tabular-nums text-xs">
         {categoriesT(TREE_PRODUCTS, { count })}
      </Badge>
   )
}

function InactiveBadge() {
   return (
      <Badge tone="neutral" className="text-xs">
         {categoriesT(ACTIVE_DISABLED)}
      </Badge>
   )
}

function ToggleCell({
   node,
   onToggleActive,
}: Readonly<{
   node: CategoryNode
   onToggleActive: (node: CategoryNode, next: boolean) => void
}>) {
   return (
      <span className="inline-flex items-center gap-2">
         <Checkbox
            checked={node.isActive}
            aria-label={categoriesT(ACTIVE_LABEL)}
            onCheckedChange={(next) => {
               onToggleActive(node, next === true)
            }}
         />
         <span className="text-2xs text-muted-foreground">
            {categoriesT(node.isActive ? STATUS_ACTIVE : STATUS_INACTIVE)}
         </span>
      </span>
   )
}

function RowActions({
   node,
   showReorder,
   onReorder,
   onAddChild,
   onQuickEdit,
   onDelete,
}: Readonly<{
   node: CategoryNode
   showReorder: boolean
}> &
   Pick<RowHandlers, 'onReorder' | 'onAddChild' | 'onQuickEdit' | 'onDelete'>) {
   const formatAdminCategoriesNodeId = () => {
      const formatted = `/admin/categories/${node.id}` as const
      return formatted
   }
   return (
      <div className="flex flex-nowrap items-center gap-1">
         {showReorder ? (
            <>
               <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title={categoriesT(MOVE_UP)}
                  aria-label={categoriesT(MOVE_UP)}
                  onClick={() => {
                     onReorder(node, -1)
                  }}
               >
                  <ChevronUpIcon className="h-4 w-4" />
               </Button>
               <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title={categoriesT(MOVE_DOWN)}
                  aria-label={categoriesT(MOVE_DOWN)}
                  onClick={() => {
                     onReorder(node, 1)
                  }}
               >
                  <ChevronDownIcon className="h-4 w-4" />
               </Button>
            </>
         ) : null}
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={categoriesT(TREE_ADD_CHILD)}
            aria-label={categoriesT(TREE_ADD_CHILD)}
            onClick={() => {
               onAddChild(node)
            }}
         >
            <PlusIcon className="h-4 w-4" />
         </Button>
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={categoriesT(TREE_QUICK_EDIT)}
            aria-label={categoriesT(TREE_QUICK_EDIT)}
            onClick={() => {
               onQuickEdit(node)
            }}
         >
            <PencilIcon className="h-4 w-4" />
         </Button>
         <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground hover:text-foreground"
            asChild
         >
            <Link
               href={formatAdminCategoriesNodeId()}
               aria-label={categoriesT(VIEW_ACTION)}
               title={categoriesT(VIEW_ACTION)}
            >
               <EyeIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
         </Button>
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={commonT(DELETE_2)}
            aria-label={commonT(DELETE_2)}
            onClick={() => {
               onDelete(node)
            }}
         >
            <Trash className="h-4 w-4 text-destructive" />
         </Button>
      </div>
   )
}

function TitleCell({
   node,
   depth,
   expanded,
   toggle,
}: Readonly<Pick<RowProps, 'node' | 'depth' | 'expanded' | 'toggle'>>) {
   const hasChildren = node.children.length > 0
   const isExpanded = expanded.has(node.id)

   const formatDepth_1_25Rem = () => {
      const formatted = `${depth * LIMIT_1_25}rem` as const
      return formatted
   }
   return (
      <div
         className="tree-indent flex min-w-0 items-center gap-1.5"
         style={{ '--tree-indent': formatDepth_1_25Rem() } as CSSProperties}
      >
         {hasChildren ? (
            <Button
               type="button"
               variant="ghost"
               size="icon-sm"
               className="h-6 w-6 cursor-pointer rounded p-1 hover:bg-secondary"
               onClick={() => {
                  toggle(node.id)
               }}
               aria-expanded={isExpanded}
               aria-label={categoriesT(
                  isExpanded ? TREE_COLLAPSE : TREE_EXPAND
               )}
            >
               {isExpanded ? (
                  <ChevronDownIcon className="h-4 w-4" />
               ) : (
                  <ChevronRightIcon className="h-4 w-4 rtl:-scale-x-100" />
               )}
            </Button>
         ) : (
            <span className="h-6 w-6 shrink-0" aria-hidden="true" />
         )}
         <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
               <span
                  className="min-w-0 truncate font-semibold"
                  title={node.title}
               >
                  {node.title}
               </span>
               {node.description ? (
                  <span className="hidden max-w-56 truncate text-2xs text-muted-foreground xl:inline">
                     {node.description}
                  </span>
               ) : null}
               {node.isActive ? null : <InactiveBadge />}
            </div>
         </div>
      </div>
   )
}

function AdminTableEmptyState({
   hasActiveFilters,
}: Readonly<{ hasActiveFilters: boolean }>) {
   return (
      <AdminEmptyState
         icon={hasActiveFilters ? SearchXIcon : FolderTreeIcon}
         title={
            hasActiveFilters
               ? categoriesT(CATEGORIES_EMPTY_TITLE)
               : categoriesT(CATEGORIES_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? categoriesT(CATEGORIES_EMPTY_DESCRIPTION)
               : categoriesT(CATEGORIES_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/categories">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {categoriesT(CATEGORIES_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : undefined
         }
      />
   )
}
export function CategoryTable({
   tree,
   sort = DEFAULT,
   hasActiveFilters = false,
   onQuickEdit,
   onAddChild,
   onDeleted,
   onChanged,
}: Readonly<CategoryTableProps>) {
   const showReorder = sort === DEFAULT
   const [expanded, setExpanded] = useState<Set<string>>(
      () => new Set(tree.map((node) => node.id))
   )
   const effectiveExpanded = hasActiveFilters
      ? new Set(collectIds(tree))
      : expanded
   const rows = flattenVisible(tree, effectiveExpanded)

   const toggle = (id: string) => {
      setExpanded((previous) => {
         const next = new Set(previous)
         if (next.has(id)) next.delete(id)
         else next.add(id)
         return next
      })
   }

   const reload = async (
      url: string,
      init: RequestInit,
      failureKey: string
   ): Promise<boolean> => {
      const response = await fetch(url, init)
      if (!response.ok) {
         toast.error(
            categoriesT(failureKey as Parameters<typeof categoriesT>[0])
         )
         return false
      }
      return true
   }

   const siblingsOf = (node: CategoryNode): CategoryNode[] => {
      /* An empty array is truthy, so an unmatched subtree has to signal
         "not found" with null — otherwise the search stops after the first
         non-matching branch and siblings later in the tree are never seen. */
      const locate = (
         nodes: CategoryNode[],
         parent: CategoryNode | null
      ): CategoryNode[] | null => {
         for (const candidate of nodes) {
            if (candidate.id === node.id)
               return parent ? parent.children : nodes
            const found = locate(candidate.children, candidate)
            if (found !== null) return found
         }
         return null
      }
      /* v8 ignore next -- every caller passes a node rendered from this tree */
      return locate(tree, null) ?? []
   }

   const onReorder = async (node: CategoryNode, offset: number) => {
      const siblings = siblingsOf(node)
      const index = siblings.findIndex((item) => item.id === node.id)
      const target = siblings[index + offset]
      if (!target) return

      /* Swap the sort keys only with the reorder endpoint; everything else is local. */
      const payload = [
         { id: node.id, parentId: node.parentId, sortOrder: target.sortOrder },
         {
            id: target.id,
            parentId: target.parentId,
            sortOrder: node.sortOrder,
         },
      ]
      const ok = await reload(
         API_ADMIN_CATEGORIES_REORDER,
         {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ items: payload }),
         },
         REORDER_FAILED_TOAST
      )
      if (ok) onChanged()
   }

   const onToggleActive = async (node: CategoryNode, next: boolean) => {
      const formatApiAdminCategoriesNodeId = () => {
         const formatted = `/api/admin/categories/${node.id}` as const
         return formatted
      }
      const ok = await reload(
         formatApiAdminCategoriesNodeId(),
         {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ isActive: next }),
         },
         ACTIVE_TOGGLE_FAILED_TOAST
      )
      if (ok) onChanged()
   }

   const onDelete = async (node: CategoryNode) => {
      const formatApiAdminCategoriesNodeId = () => {
         const formatted = `/api/admin/categories/${node.id}` as const
         return formatted
      }
      const ok = await reload(
         formatApiAdminCategoriesNodeId(),
         { method: HTTP_DELETE_METHOD },
         DELETE_FAILED_TOAST
      )
      if (ok) onDeleted()
   }

   if (rows.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   return (
      <>
         {/* Desktop / tablet table */}
         <div className="bg-card hidden max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {categoriesT(COL_TITLE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {categoriesT(COL_PRODUCTS)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {categoriesT(COL_STATUS)}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-60 min-w-60 border-s border-border bg-secondary px-2 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {categoriesT(COL_ACTIONS)}
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {rows.map(({ node, depth }) => (
                     <tr
                        key={node.id}
                        className="group align-middle transition-colors hover:bg-muted/40"
                     >
                        <td className="px-3 py-2">
                           <TitleCell
                              node={node}
                              depth={depth}
                              expanded={effectiveExpanded}
                              toggle={toggle}
                           />
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                           {nf.format(node.productCount)}
                        </td>
                        <td className="px-3 py-2">
                           <ToggleCell
                              node={node}
                              onToggleActive={(item, next) => {
                                 void onToggleActive(item, next)
                              }}
                           />
                        </td>
                        <td className="sticky end-0 z-10 w-60 min-w-60 border-s border-border bg-card group-hover:bg-secondary px-2 py-2">
                           <RowActions
                              node={node}
                              showReorder={showReorder}
                              onReorder={(item, offset) => {
                                 void onReorder(item, offset)
                              }}
                              onAddChild={(item) => {
                                 onAddChild(item.id)
                              }}
                              onQuickEdit={onQuickEdit}
                              onDelete={(item) => {
                                 void onDelete(item)
                              }}
                           />
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {/* Mobile cards */}
         <ul className="grid grid-cols-1 gap-2 md:hidden">
            {rows.map(({ node, depth }) => {
               const hasChildren = node.children.length > 0
               const isExpanded = effectiveExpanded.has(node.id)

               const formatDepth_0_75Rem = () => {
                  const formatted = `${depth * LIMIT_0_75}rem` as const
                  return formatted
               }
               const formatDepth_0_75_1_75Rem = () => {
                  const formatted =
                     `${depth * LIMIT_0_75 + LIMIT_1_75}rem` as const
                  return formatted
               }
               return (
                  <li
                     key={node.id}
                     className="min-w-0 rounded-lg border border-border bg-card p-3"
                  >
                     <div className="flex items-start justify-between gap-2">
                        <div
                           className="tree-indent flex min-w-0 items-center gap-1.5"
                           style={
                              {
                                 '--tree-indent': formatDepth_0_75Rem(),
                              } as CSSProperties
                           }
                        >
                           {hasChildren ? (
                              <Button
                                 type="button"
                                 variant="ghost"
                                 size="icon-sm"
                                 className="h-6 w-6 cursor-pointer rounded p-1 hover:bg-secondary"
                                 onClick={() => {
                                    toggle(node.id)
                                 }}
                                 aria-expanded={isExpanded}
                                 aria-label={categoriesT(
                                    isExpanded ? TREE_COLLAPSE : TREE_EXPAND
                                 )}
                              >
                                 {isExpanded ? (
                                    <ChevronDownIcon className="h-4 w-4" />
                                 ) : (
                                    <ChevronRightIcon className="h-4 w-4 rtl:-scale-x-100" />
                                 )}
                              </Button>
                           ) : (
                              <span
                                 className="h-6 w-6 shrink-0"
                                 aria-hidden="true"
                              />
                           )}
                           <span className="min-w-0 truncate text-sm font-semibold">
                              {node.title}
                           </span>
                           {node.isActive ? null : <InactiveBadge />}
                        </div>
                        <ProductCountBadge count={node.productCount} />
                     </div>
                     {node.description ? (
                        <p
                           className="tree-indent mt-1 truncate text-2xs text-muted-foreground"
                           style={
                              {
                                 '--tree-indent': formatDepth_0_75_1_75Rem(),
                              } as CSSProperties
                           }
                        >
                           {node.description}
                        </p>
                     ) : null}
                     <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
                        <ToggleCell
                           node={node}
                           onToggleActive={(item, next) => {
                              void onToggleActive(item, next)
                           }}
                        />
                        <RowActions
                           node={node}
                           showReorder={showReorder}
                           onReorder={(item, offset) => {
                              void onReorder(item, offset)
                           }}
                           onAddChild={(item) => {
                              onAddChild(item.id)
                           }}
                           onQuickEdit={onQuickEdit}
                           onDelete={(item) => {
                              void onDelete(item)
                           }}
                        />
                     </div>
                  </li>
               )
            })}
         </ul>
      </>
   )
}

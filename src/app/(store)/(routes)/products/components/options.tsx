'use client'

import { Button } from '@/components/ui/button'
import {
   Command,
   CommandEmpty,
   CommandGroup,
   CommandInput,
   CommandItem,
} from '@/components/ui/command'
import {
   Popover,
   PopoverContent,
   PopoverTrigger,
} from '@/components/ui/popover'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useSyncedState } from '@/hooks/use-synced-state'
import { categoryNavigationParams } from '@/lib/category-navigation'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { ArrowUpDownIcon, Check, ChevronsUpDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import React from 'react'

const FEATURED = 'featured' as const
const SORT = 'sort' as const
const PAGE = 'page' as const
const CATEGORY = 'category' as const
const BRAND = 'brand' as const
const TRUE = 'true' as const
const IS_AVAILABLE = 'isAvailable' as const

interface CategoryOption {
   id: string
   title: string
   parentId?: string | null
}

interface BrandOption {
   id: string
   title: string
}

export function SortBy({
   initialData,
}: Readonly<{ initialData?: string | null }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   const [value, setValue] = useSyncedState<string>(initialData || FEATURED)

   return (
      <Select
         dir="rtl"
         value={value}
         onValueChange={(nextValue) => {
            const current = new URLSearchParams(searchParams.toString())
            current.set(SORT, nextValue)
            current.delete(PAGE)
            setValue(nextValue)
            const formatPathnameCurrentToString = () => {
               const formatted = `${pathname}?${current.toString()}` as const
               return formatted
            }
            router.replace(formatPathnameCurrentToString(), {
               scroll: false,
            })
         }}
      >
         <SelectTrigger
            className="h-11 w-full px-3.5"
            dir="rtl"
            aria-label={t('sortPlaceholder')}
         >
            <span className="flex min-w-0 items-center gap-2">
               <ArrowUpDownIcon
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
               />
               <SelectValue placeholder={t('sortPlaceholder')} />
            </span>
         </SelectTrigger>
         <SelectContent dir="rtl">
            <SelectItem value="featured">{t('sortFeatured')}</SelectItem>
            <SelectItem value="most_expensive">
               {t('sortMostExpensive')}
            </SelectItem>
            <SelectItem value="least_expensive">
               {t('sortLeastExpensive')}
            </SelectItem>
         </SelectContent>
      </Select>
   )
}

export function CategoriesCombobox({
   categories,
   initialCategory,
}: Readonly<{
   categories: CategoryOption[]
   initialCategory?: string | null
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   const [open, setOpen] = React.useState(false)
   const [value, setValue] = useSyncedState<string>(initialCategory || '')
   const selectedCategory =
      categories.find((item) => item.id === value) ??
      categories.find((item) => item.title === value)

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button
               variant="outline"
               role="combobox"
               aria-expanded={open}
               aria-label={t('categoryFilterLabel')}
               className="w-full justify-between"
               dir="rtl"
            >
               <span className="truncate">
                  {selectedCategory?.title || value || t('allCategories')}
               </span>
               <ChevronsUpDown className="me-2 h-4 shrink-0 opacity-50" />
            </Button>
         </PopoverTrigger>
         <PopoverContent
            className="w-(--radix-popover-trigger-width) p-0"
            dir="rtl"
         >
            <Command dir="rtl">
               <CommandInput placeholder={t('searchCategoryPlaceholder')} />
               <CommandEmpty>{t('noCategoryFound')}</CommandEmpty>
               <CommandGroup>
                  {categories.map((category: CategoryOption) => (
                     <CommandItem
                        key={category.id}
                        value={category.id}
                        keywords={[category.title]}
                        onSelect={() => {
                           const selected = category.id
                           const current = categoryNavigationParams(
                              new URLSearchParams(searchParams.toString())
                           )
                           if (category.id === selectedCategory?.id) {
                              current.delete(CATEGORY)
                              setValue('')
                           } else {
                              current.set(CATEGORY, selected)
                              setValue(selected)
                           }
                           current.delete(PAGE)
                           const query = current.toString()
                           const formatPathnameQuery = () => {
                              const formatted = `${pathname}?${query}` as const
                              return formatted
                           }
                           router.replace(
                              query ? formatPathnameQuery() : pathname,
                              { scroll: false }
                           )
                           setOpen(false)
                        }}
                     >
                        <Check
                           className={cn(
                              'me-2 h-4 w-4',
                              selectedCategory?.id === category.id
                                 ? 'opacity-100'
                                 : 'opacity-0'
                           )}
                        />
                        {category.title}
                     </CommandItem>
                  ))}
               </CommandGroup>
            </Command>
         </PopoverContent>
      </Popover>
   )
}

export function BrandsCombobox({
   brands,
   initialBrand,
}: Readonly<{
   brands: BrandOption[]
   initialBrand?: string | null
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   const [open, setOpen] = React.useState(false)
   const [value, setValue] = useSyncedState<string>(initialBrand || '')
   const selectedBrand =
      brands.find((item) => item.id === value) ??
      brands.find((item) => item.title === value)

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <Button
               variant="outline"
               role="combobox"
               aria-expanded={open}
               aria-label={t('brandFilterLabel')}
               className="w-full justify-between"
               dir="rtl"
            >
               <span className="truncate">
                  {selectedBrand?.title || value || t('allBrands')}
               </span>
               <ChevronsUpDown className="me-2 h-4 shrink-0 opacity-50" />
            </Button>
         </PopoverTrigger>
         <PopoverContent
            className="w-(--radix-popover-trigger-width) p-0"
            dir="rtl"
         >
            <Command dir="rtl">
               <CommandInput placeholder={t('searchBrandPlaceholder')} />
               <CommandEmpty>{t('noBrandFound')}</CommandEmpty>
               <CommandGroup>
                  {brands.map((brand: BrandOption) => (
                     <CommandItem
                        key={brand.id}
                        value={brand.id}
                        keywords={[brand.title]}
                        onSelect={() => {
                           const selected = brand.id
                           const current = new URLSearchParams(
                              searchParams.toString()
                           )
                           if (brand.id === selectedBrand?.id) {
                              current.delete(BRAND)
                              setValue('')
                           } else {
                              current.set(BRAND, selected)
                              setValue(selected)
                           }
                           current.delete(PAGE)
                           const query = current.toString()
                           const formatPathnameQuery = () => {
                              const formatted = `${pathname}?${query}` as const
                              return formatted
                           }
                           router.replace(
                              query ? formatPathnameQuery() : pathname,
                              { scroll: false }
                           )
                           setOpen(false)
                        }}
                     >
                        <Check
                           className={cn(
                              'me-2 h-4 w-4',
                              selectedBrand?.id === brand.id
                                 ? 'opacity-100'
                                 : 'opacity-0'
                           )}
                        />
                        {brand.title}
                     </CommandItem>
                  ))}
               </CommandGroup>
            </Command>
         </PopoverContent>
      </Popover>
   )
}

export function AvailableToggle({
   initialData,
}: Readonly<{ initialData?: string | null }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.products)
   const router = useRouter()
   const pathname = usePathname()
   const searchParams = useSearchParams()
   const [value, setValue] = useSyncedState<boolean>(initialData === TRUE)

   return (
      <div
         className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-secondary px-3.5 transition-colors hover:bg-accent"
         dir="rtl"
      >
         <label
            htmlFor="available"
            className="cursor-pointer text-sm font-medium"
         >
            {t('availableOnly')}
         </label>
         <Switch
            dir="rtl"
            checked={value}
            onCheckedChange={(checked: boolean) => {
               const current = new URLSearchParams(searchParams.toString())
               current.set(IS_AVAILABLE, String(checked))
               current.delete(PAGE)
               setValue(checked)
               const formatPathnameCurrentToString = () => {
                  const formatted = `${pathname}?${current.toString()}` as const
                  return formatted
               }
               router.replace(formatPathnameCurrentToString(), {
                  scroll: false,
               })
            }}
            id="available"
         />
      </div>
   )
}

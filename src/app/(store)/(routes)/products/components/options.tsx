'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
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
import { cn } from '@/lib/utils'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import React from 'react'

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
   const [value, setValue] = useSyncedState<string>(initialData || 'featured')

   return (
      <Select
         dir="rtl"
         value={value}
         onValueChange={(nextValue) => {
            const current = new URLSearchParams(searchParams.toString())
            current.set('sort', nextValue)
            current.delete('page')
            setValue(nextValue)
            router.replace(`${pathname}?${current.toString()}`, {
               scroll: false,
            })
         }}
      >
         <SelectTrigger
            className="w-full"
            dir="rtl"
            aria-label={t('sortPlaceholder')}
         >
            <SelectValue placeholder={t('sortPlaceholder')} />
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
                              current.delete('category')
                              setValue('')
                           } else {
                              current.set('category', selected)
                              setValue(selected)
                           }
                           current.delete('page')
                           const query = current.toString()
                           router.replace(
                              query ? `${pathname}?${query}` : pathname,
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
                              current.delete('brand')
                              setValue('')
                           } else {
                              current.set('brand', selected)
                              setValue(selected)
                           }
                           current.delete('page')
                           const query = current.toString()
                           router.replace(
                              query ? `${pathname}?${query}` : pathname,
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
   const [value, setValue] = useSyncedState<boolean>(initialData === 'true')

   return (
      <div
         className="flex min-h-10 w-full items-center justify-center gap-3 rounded-md border border-border px-3"
         dir="rtl"
      >
         <Switch
            dir="rtl"
            checked={value}
            onCheckedChange={(checked: boolean) => {
               const current = new URLSearchParams(searchParams.toString())
               current.set('isAvailable', String(checked))
               current.delete('page')
               setValue(checked)
               router.replace(`${pathname}?${current.toString()}`, {
                  scroll: false,
               })
            }}
            id="available"
         />
         <label htmlFor="available" className="text-sm">
            {t('availableOnly')}
         </label>
      </div>
   )
}

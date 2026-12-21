'use client'

import { AlertModal } from '@/components/modals/alert-modal'
import { Heading } from '@/components/native/heading'
import { Button } from '@/components/ui/button'
import {
   Form,
   FormControl,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { LocationPicker } from '@/components/ui/location-picker'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import {
   normalizeIranianMobile,
   normalizeIranianPostalCode,
   normalizePersianText,
} from '@/lib/address'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const LIMIT_80 = 80
const LIMIT_5 = 5
const HTTP_INTERNAL_ERROR_STATUS = 500
const SAVE_CHANGES = 'saveChanges' as const
const API_ADDRESSES = '/api/addresses' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const PROFILE_ADDRESSES = `/profile/addresses` as const
const GENERIC_ERROR = 'genericError' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const CITY_ID = 'cityId' as const
const PROVINCE_ID = 'provinceId' as const

/* The browser cannot see a server message, so the customer's own language is
   used for the field-level rules. The same rules run again in
   `src/lib/address.ts` on the server, which is the authoritative check. */
const IRANIAN_MOBILE = /^09\d{9}$/
const IRANIAN_POSTAL_CODE = /^\d{10}$/

const formSchema = z.object({
   cityId: z.string().optional(),
   provinceId: z.string().optional(),
   city: z
      .string()
      .transform(normalizePersianText)
      .pipe(z.string().min(1).max(LIMIT_80)),
   address: z
      .string()
      .transform(normalizePersianText)
      .pipe(z.string().min(LIMIT_5).max(HTTP_INTERNAL_ERROR_STATUS)),
   phone: z
      .string()
      .transform(normalizeIranianMobile)
      .pipe(z.string().regex(IRANIAN_MOBILE)),
   postalCode: z
      .string()
      .transform(normalizeIranianPostalCode)
      .pipe(z.string().regex(IRANIAN_POSTAL_CODE)),
})

type AddressFormValues = z.input<typeof formSchema>

/** The columns the editor renders; nothing else is passed to the client. */
interface EditableAddress {
   id: string
   city: string
   cityId?: string | null
   provinceId?: string | null
   address: string
   phone: string
   postalCode: string
}

interface AddressFormProps {
   initialData: EditableAddress | null
}

export const AddressForm: React.FC<AddressFormProps> = ({ initialData }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()

   const [open, setOpen] = useState(false)
   const [loading, setLoading] = useState(false)

   const title = initialData ? t('editAddressTitle') : t('createAddressTitle')
   const description = initialData
      ? t('editAddressDesc')
      : t('createAddressDesc')
   const toastMessage = initialData ? t('addressUpdated') : t('addressCreated')
   const action = initialData ? commonT(SAVE_CHANGES) : t('submitAddress')

   const form = useForm<AddressFormValues>({
      resolver: zodResolver(formSchema),
      defaultValues: initialData
         ? {
              city: initialData.city,
              cityId: initialData.cityId ?? undefined,
              provinceId: initialData.provinceId ?? undefined,
              address: initialData.address,
              phone: initialData.phone,
              postalCode: initialData.postalCode,
           }
         : {
              phone: '',
              city: '',
              address: '',
              postalCode: '',
           },
   })

   const onSubmit = async (data: AddressFormValues) => {
      try {
         setLoading(true)

         /* An edit used to `POST /api/addresses`, which created a duplicate
            address instead of updating the one on screen. */
         const formatApiAddressesEncodeUricomponentInitialDataI = () => {
            const formatted =
               `/api/addresses/${encodeURIComponent(initialData?.id ?? '')}` as const
            return formatted
         }
         const response = await fetch(
            initialData
               ? formatApiAddressesEncodeUricomponentInitialDataI()
               : API_ADDRESSES,
            {
               method: initialData ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify(data),
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         /* `fetch` resolves for 4xx/5xx too; without this check the customer
            saw the success toast after a rejected save. */
         const formatAddressSaveFailedResponseStatus = () => {
            const formatted = `ADDRESS_SAVE_FAILED:${response.status}` as const
            return formatted
         }
         if (!response.ok)
            throw new Error(formatAddressSaveFailedResponseStatus())

         router.refresh()
         router.push(PROFILE_ADDRESSES)
         toast.success(toastMessage)
      } catch {
         toast.error(commonT(GENERIC_ERROR))
      } finally {
         setLoading(false)
      }
   }

   const onDelete = async () => {
      /* Programmatic path only: the affordance is hidden without an id. */
      /* v8 ignore next */
      if (!initialData) return

      try {
         setLoading(true)

         const formatApiAddressesEncodeUricomponentInitialDataI =
            `/api/addresses/${encodeURIComponent(initialData?.id ?? '')}` as const
         const response = await fetch(
            formatApiAddressesEncodeUricomponentInitialDataI,
            {
               method: HTTP_DELETE_METHOD,
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         const formatAddressDeleteFailedResponseStatus = () => {
            const formatted =
               `ADDRESS_DELETE_FAILED:${response.status}` as const
            return formatted
         }
         if (!response.ok)
            throw new Error(formatAddressDeleteFailedResponseStatus())

         router.refresh()
         router.push(PROFILE_ADDRESSES)
         toast.success(t('addressDeleted'))
      } catch {
         toast.error(t('addressDeleteFailed'))
      } finally {
         setLoading(false)
         setOpen(false)
      }
   }

   return (
      <>
         <AlertModal
            isOpen={open}
            onClose={() => {
               setOpen(false)
            }}
            onConfirm={() => {
               void onDelete()
            }}
            loading={loading}
         />
         <div className="flex items-center justify-between">
            <Heading title={title} description={description} />
            {initialData && (
               <Button
                  disabled={loading}
                  variant="destructive"
                  size="sm"
                  aria-label={t('deleteAddressAria')}
                  onClick={() => {
                     setOpen(true)
                  }}
               >
                  <Trash className="h-4" />
               </Button>
            )}
         </div>
         <Separator />
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  void form.handleSubmit(onSubmit)(event)
               }}
               className="space-y-8 w-full"
            >
               <div className="md:grid md:grid-cols-3 gap-8">
                  <FormField
                     control={form.control}
                     name="city"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('colCity')}</FormLabel>
                           <FormControl>
                              <LocationPicker
                                 cityId={initialData?.cityId ?? undefined}
                                 provinceId={
                                    initialData?.provinceId ?? undefined
                                 }
                                 disabled={loading}
                                 value={field.value}
                                 onChange={(city, cityId, provinceId) => {
                                    field.onChange(city)
                                    form.setValue(CITY_ID, cityId)
                                    form.setValue(PROVINCE_ID, provinceId)
                                 }}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />

                  <FormField
                     control={form.control}
                     name="phone"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('colPhone')}</FormLabel>
                           <FormControl>
                              {/* `tel` + numeric hints keep the Persian keyboard
                                  from offering letters for a phone number. */}
                              <Input
                                 disabled={loading}
                                 type="tel"
                                 inputMode="tel"
                                 dir="ltr"
                                 autoComplete="tel-national"
                                 placeholder={t('phonePlaceholder')}
                                 {...field}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name="postalCode"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('colPostal')}</FormLabel>
                           <FormControl>
                              <Input
                                 disabled={loading}
                                 inputMode="numeric"
                                 dir="ltr"
                                 autoComplete="postal-code"
                                 placeholder={t('postalPlaceholder')}
                                 {...field}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <div className="col-span-2">
                     <FormField
                        control={form.control}
                        name="address"
                        render={({ field }) => (
                           <FormItem>
                              <FormLabel>{t('exactAddressLabel')}</FormLabel>
                              <FormControl>
                                 <Textarea
                                    disabled={loading}
                                    rows={3}
                                    autoComplete="street-address"
                                    placeholder={t('exactAddressPlaceholder')}
                                    {...field}
                                 />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                  </div>
               </div>
               <Button disabled={loading} className="ml-auto" type="submit">
                  {action}
               </Button>
            </form>
         </Form>
      </>
   )
}

'use client'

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
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import type { UserWithIncludes } from '@/types/prisma'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { type Resolver, useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const MAX_NAME_120 = 120
const CONTRACT_SAVECHANGES = 'saveChanges' as const
const EMPTY_BIRTHDATE_VALUE = '---' as const
const API_PROFILE_PATH = '/api/profile' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const CODE_PROFILE_UPDATE_FAILED = 'PROFILE_UPDATE_FAILED' as const
const CONTRACT_GENERICERROR = 'genericError' as const

const formSchema = z.object({
   name: z.string().trim().min(1).max(MAX_NAME_120),
   email: z.string(),
   phone: z.string(),
})

type UserFormValues = z.infer<typeof formSchema>

interface UserFormProps {
   initialData: Pick<UserWithIncludes, 'name' | 'email' | 'phone'> | null
}

export const UserForm: React.FC<UserFormProps> = ({ initialData }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()

   const [loading, setLoading] = useState(false)

   const toastMessage = t('userUpdated')
   const action = commonT(CONTRACT_SAVECHANGES)

   /* Projected, not spread: the row carries relations the form never edits. */
   const defaultValues: UserFormValues = initialData
      ? {
           name: initialData.name ?? '',
           email: initialData.email ?? '',
           phone: initialData.phone ?? '',
        }
      : {
           name: EMPTY_BIRTHDATE_VALUE,
           phone: EMPTY_BIRTHDATE_VALUE,
           email: EMPTY_BIRTHDATE_VALUE,
        }

   const form = useForm<UserFormValues>({
      /* zodResolver re-infers TFieldValues from the schema, which then
         disagrees with the explicit `UserFormValues`; the same cast the
         payment form uses keeps the form typed and the resolver honest. */
      resolver: zodResolver(formSchema) as unknown as Resolver<UserFormValues>,
      defaultValues,
   })

   const onSubmit = async (data: UserFormValues) => {
      try {
         setLoading(true)

         const response = await fetch(API_PROFILE_PATH, {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ name: data.name }),
            cache: FETCH_CACHE_NO_STORE,
         })

         if (!response.ok) {
            throw new Error(CODE_PROFILE_UPDATE_FAILED)
         }

         router.refresh()
         toast.success(toastMessage)
      } catch {
         toast.error(commonT(CONTRACT_GENERICERROR))
      } finally {
         setLoading(false)
      }
   }

   return (
      <Form {...form}>
         <form
            onSubmit={(event) => {
               void form.handleSubmit(onSubmit)(event)
            }}
            className="space-y-2 w-full"
         >
            <FormField
               control={form.control}
               name="name"
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>{t('fullNameLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           disabled={loading}
                           placeholder={t('fullNamePlaceholder')}
                           {...field}
                        />
                     </FormControl>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <FormField
               control={form.control}
               name="email"
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>{t('emailLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           disabled
                           placeholder={t('emailLabel')}
                           {...field}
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
                     <FormLabel>{t('mobileLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           disabled
                           placeholder={t('mobileLabel')}
                           {...field}
                        />
                     </FormControl>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <Button disabled={loading} className="ml-auto" type="submit">
               {action}
            </Button>
         </form>
      </Form>
   )
}

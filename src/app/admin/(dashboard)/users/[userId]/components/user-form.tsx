'use client'

import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { Checkbox } from '@/components/admin/ui/checkbox'
import {
   Form,
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { contactSchema } from '@/lib/admin/user-contact'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { zodResolver } from '@hookform/resolvers/zod'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { type Resolver, useForm, useWatch } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const SAVE_CHANGES = 'saveChanges' as const
const VALUE_ = '---' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ADMIN_USERS = `/admin/users` as const
const GENERIC_ERROR = 'genericError' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_users_userId_components_user_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The contact fields come from the shared rule, so the form and the PATCH
 * route cannot disagree about what "at least one of email or phone" means.
 * `isBanned` is edited here too but is not part of it — banning is an action,
 * not a contact detail.
 */
const formSchema = contactSchema.and(
   z.object({
      name: z.string().trim().min(1, runtimeT('minLine34')),
      isBanned: z.boolean().default(false).optional(),
      /* Blank means "leave the customer's password unchanged" — the PATCH
         route reads it the same way. */
      customerPassword: z.string().max(200).optional(),
   })
)

type UserFormValues = z.infer<typeof formSchema>

/**
 * Only the fields this form edits.
 *
 * It used to take `UserWithIncludes`, the full row with every relation, which
 * was fine when the detail page loaded everything with `include`. The page now
 * selects explicitly and does not load `addresses`/`payments` at all, so a form
 * that demanded them forced the loader to keep fetching data nothing renders.
 */
interface UserFormProps {
   initialData: {
      name: string | null
      email: string | null
      phone: string | null
      username?: string | null
      isCustomer?: boolean
      isBanned: boolean
   } | null
}

export const UserForm: React.FC<UserFormProps> = ({ initialData }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const params = useParams()
   const router = useRouter()

   const [loading, setLoading] = useState(false)

   const toastMessage = t('updatedToast')
   const action = commonT(SAVE_CHANGES)

   /* Projected, not spread: the row carries relations and nullables the form
      never edits, and feeding them to `defaultValues` both widened the type and
      round-tripped fields the PATCH schema ignores. */
   /* A row written before the mobile rule existed can hold «0912». Loading it
      into the field would make every save fail validation on a value the
      operator never touched, with the error under a number that looks fine to
      them. So the field starts empty and a hint says what is stored; leaving it
      empty means PATCH does not send `phone` at all, which keeps the old value
      untouched until someone types a real one. */
   const storedPhone = initialData?.phone ?? ''
   const phoneIsLegacy = storedPhone !== '' && !/^09\d{9}$/.test(storedPhone)

   const defaultValues: UserFormValues = initialData
      ? {
           name: initialData.name ?? '',
           email: initialData.email ?? '',
           phone: phoneIsLegacy ? '' : storedPhone,
           username: initialData.username ?? '',
           customerPassword: '',
           isBanned: initialData.isBanned,
        }
      : {
           name: VALUE_,
           phone: VALUE_,
           email: VALUE_,
           username: '',
           customerPassword: '',
           isBanned: false,
        }

   const form = useForm<UserFormValues>({
      /* zodResolver re-infers TFieldValues from the schema, which then
         disagrees with the explicit `UserFormValues`; the same cast the
         payment form uses keeps the form typed and the resolver honest. */
      resolver: zodResolver(formSchema) as unknown as Resolver<UserFormValues>,
      defaultValues,
   })

   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const watched = useWatch({ control: form.control })
   const [step, setStep] = useState(0)
   useUnsavedChangesGuard(
      form.formState.isDirty && !loading,
      commonT('unsavedChanges')
   )

   const onSubmit = async (data: UserFormValues) => {
      try {
         setLoading(true)

         /* These rows already exist — the admin panel edits, it never creates a
            user, an order or a payment out of thin air. */
         const formatApiAdminUsersLine124 = () => {
            const formatted =
               `/api/admin/users/${String(params.userId)}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminUsersLine124(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(data),
            cache: FETCH_CACHE_NO_STORE,
         })

         /* A failed PATCH has to be visible: silently claiming success is how a
            broken control stays broken for months. */
         if (!response.ok) {
            const problem = await response.json().catch(() => null)
            throw new Error(
               problem?.message === 'USERNAME_TAKEN'
                  ? t('customerUsernameTaken')
                  : (problem?.message ?? `${response.status}`)
            )
         }

         router.refresh()
         router.push(ADMIN_USERS)
         toast.success(toastMessage)
      } catch (error) {
         toast.error(
            error instanceof Error ? error.message : commonT(GENERIC_ERROR)
         )
      } finally {
         setLoading(false)
      }
   }

   const identityFields = (
      <div className="grid grid-cols-1 gap-4">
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
                  <FormLabel>{t('colEmail')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={loading}
                        placeholder={t('colEmail')}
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
                  <FormLabel>{t('colPhone')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={loading}
                        placeholder={t('colPhone')}
                        {...field}
                     />
                  </FormControl>
                  <FormDescription>
                     {phoneIsLegacy
                        ? t('legacyPhoneHint', { phone: storedPhone })
                        : null}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         {initialData?.isCustomer === false ? null : (
            <>
               <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                     <FormItem>
                        <FormLabel>{t('customerUsernameLabel')}</FormLabel>
                        <FormControl>
                           <Input
                              dir="ltr"
                              disabled={loading}
                              placeholder={t('customerUsernameLabel')}
                              {...field}
                              value={field.value ?? ''}
                           />
                        </FormControl>
                        <FormDescription>
                           {t('customerUsernameHint')}
                        </FormDescription>
                        <FormMessage />
                     </FormItem>
                  )}
               />
               <FormField
                  control={form.control}
                  name="customerPassword"
                  render={({ field }) => (
                     <FormItem>
                        <FormLabel>{t('customerPasswordLabel')}</FormLabel>
                        <FormControl>
                           <Input
                              dir="ltr"
                              type="password"
                              disabled={loading}
                              placeholder={t('customerPasswordLabel')}
                              {...field}
                              value={field.value ?? ''}
                           />
                        </FormControl>
                        <FormDescription>
                           {t('customerPasswordUnchangedHint')}
                        </FormDescription>
                        <FormMessage />
                     </FormItem>
                  )}
               />
            </>
         )}
      </div>
   )

   const accessField = (
      <FormField
         control={form.control}
         name="isBanned"
         render={({ field }) => (
            <FormItem className="flex flex-row items-start gap-3 rounded-md border p-4">
               <FormControl>
                  <Checkbox
                     checked={field.value}
                     onCheckedChange={field.onChange}
                  />
               </FormControl>
               <div className="space-y-1 leading-none">
                  <FormLabel>{t('banLabel')}</FormLabel>
                  <FormDescription>{t('banDesc')}</FormDescription>
               </div>
            </FormItem>
         )}
      />
   )

   const review = (
      <div className="grid grid-cols-1 gap-4">
         <p className="text-sm text-muted-foreground">
            {wizardT('checkBeforeSave')}
         </p>
         <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
            <div>
               <dt className="text-muted-foreground">{t('fullNameLabel')}</dt>
               <dd className="font-medium">
                  {watched.name || wizardT('notSet')}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('colEmail')}</dt>
               <dd className="font-medium" dir="ltr">
                  {watched.email || wizardT('notSet')}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('colPhone')}</dt>
               <dd className="font-medium" dir="ltr">
                  {watched.phone ||
                     (phoneIsLegacy ? storedPhone : wizardT('notSet'))}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">
                  {t('customerUsernameLabel')}
               </dt>
               <dd className="font-medium" dir="ltr">
                  {watched.username || wizardT('notSet')}
               </dd>
            </div>
            <div>
               <dt className="text-muted-foreground">{t('banLabel')}</dt>
               <dd className="font-medium">
                  {watched.isBanned ? t('status_banned') : t('status_active')}
               </dd>
            </div>
         </dl>
      </div>
   )

   return (
      <Form {...form}>
         <form
            onSubmit={(event) => {
               void form.handleSubmit(onSubmit, () => {
                  setStep(0)
               })(event)
            }}
            className="w-full"
         >
            <AdminWizard
               stepIndex={step}
               onStepChange={setStep}
               editMode={Boolean(initialData)}
               loading={loading}
               submitLabel={action}
               steps={[
                  {
                     id: 'identity',
                     label: wizardT('identity'),
                     validate: () =>
                        form.trigger([
                           'name',
                           'email',
                           'phone',
                           'username',
                           'customerPassword',
                        ]),
                     hasError: Boolean(
                        form.formState.errors.name ||
                        form.formState.errors.email ||
                        form.formState.errors.phone ||
                        form.formState.errors.username ||
                        form.formState.errors.customerPassword
                     ),
                     content: identityFields,
                  },
                  {
                     id: 'access',
                     label: wizardT('access'),
                     content: accessField,
                  },
                  {
                     id: 'review',
                     label: wizardT('review'),
                     content: review,
                  },
               ]}
            />
         </form>
      </Form>
   )
}

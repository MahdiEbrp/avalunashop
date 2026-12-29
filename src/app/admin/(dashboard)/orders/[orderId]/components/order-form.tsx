'use client'

import { Button } from '@/components/admin/ui/button'
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/admin/ui/dialog'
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
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
   ORDER_STATUSES,
   ORDER_STATUS_LABELS,
   type OrderStatus,
   getNextOrderStatuses,
   isTerminalOrderStatus,
} from '@/lib/order-status'
import { isCodOrder } from '@/lib/payment-methods'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import type { OrderWithIncludes } from '@/types/prisma'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslations } from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const PERCENT_SCALE = 100
const PENDING_PAYMENT = 'PendingPayment' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ADMIN_ORDERS = '/admin/orders' as const
const GENERIC_ERROR = 'genericError' as const
const SAVE_CHANGES = 'saveChanges' as const

const formSchema = z.object({
   status: z.enum(ORDER_STATUSES),
   shippingTrackingNumber: z.string().max(PERCENT_SCALE),
})

type OrderFormValues = z.infer<typeof formSchema>

interface OrderFormProps {
   // `null` is the create-form state; retain it explicitly for generated Prisma types.
   // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents -- generated Prisma type is unavailable to local lint without postinstall
   initialData: OrderWithIncludes | null
}

export const OrderForm: React.FC<OrderFormProps> = ({ initialData }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminOrders)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const params = useParams()
   const router = useRouter()
   const [loading, setLoading] = useState(false)
   const [cancelOpen, setCancelOpen] = useState(false)
   const [cancelReason, setCancelReason] = useState('')
   const onCancel = async () => {
      try {
         setLoading(true)
         const response = await fetch(
            `/api/admin/orders/${String(params.orderId)}`,
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify({
                  status: 'Cancelled',
                  ...(cancelReason.trim()
                     ? { cancelReason: cancelReason.trim() }
                     : {}),
               }),
               cache: FETCH_CACHE_NO_STORE,
            }
         )
         if (!response.ok) {
            const problem = await response.json().catch(() => null)
            throw new Error(problem?.message ?? `${response.status}`)
         }
         setCancelOpen(false)
         router.refresh()
         toast.success('سفارش لغو شد')
      } catch (error) {
         toast.error(
            error instanceof Error ? error.message : commonT(GENERIC_ERROR)
         )
      } finally {
         setLoading(false)
      }
   }

   const currentStatus: OrderStatus = initialData?.status ?? PENDING_PAYMENT
   /* پرداخت در محل orders are confirmed unpaid; fulfilment still advances
      and delivery is when the cash (and isPaid) lands. */
   const nextStatuses =
      initialData?.isPaid || isCodOrder(initialData ?? {})
         ? getNextOrderStatuses(currentStatus)
         : []

   /* Cancelled/refunded/returned orders are closed: no tracking edits. */
   const shipmentClosed = isTerminalOrderStatus(currentStatus)

   const cancellable =
      initialData != null &&
      !initialData.isPaid &&
      (currentStatus === 'PendingPayment' || currentStatus === 'Processing')

   const form = useForm<OrderFormValues>({
      resolver: zodResolver(formSchema),
      defaultValues: {
         status: currentStatus,
         shippingTrackingNumber: initialData?.shippingTrackingNumber ?? '',
      },
   })

   const onSubmit = async (data: OrderFormValues) => {
      try {
         setLoading(true)
         const formatApiAdminOrdersStringParamsOrderId = () => {
            const formatted =
               `/api/admin/orders/${String(params.orderId)}` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminOrdersStringParamsOrderId(),
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify(data),
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         if (!response.ok) {
            const problem = await response.json().catch(() => null)
            throw new Error(problem?.message ?? `${response.status}`)
         }

         router.refresh()
         router.push(ADMIN_ORDERS)
         toast.success(t('updatedToast'))
      } catch (error) {
         toast.error(
            error instanceof Error ? error.message : commonT(GENERIC_ERROR)
         )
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
            className="block w-full space-y-2"
         >
            {initialData?.paymentMethodName && (
               <div className="space-y-1 text-sm">
                  <p>
                     <span className="font-semibold">
                        {t('paymentMethodLabel')}:{' '}
                     </span>
                     {initialData.paymentMethodName}
                  </p>
                  <p className="text-muted-foreground">
                     {t('paymentMethodCodNote')}
                  </p>
               </div>
            )}
            <FormField
               control={form.control}
               name="status"
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>{t('statusLabel')}</FormLabel>
                     <Select
                        dir="rtl"
                        name={field.name}
                        disabled={loading || nextStatuses.length === 0}
                        value={field.value}
                        onValueChange={field.onChange}
                     >
                        <FormControl>
                           <SelectTrigger className="h-10 w-full border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent">
                              <SelectValue />
                           </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                           <SelectItem value={currentStatus}>
                              {ORDER_STATUS_LABELS[currentStatus]}
                           </SelectItem>
                           {nextStatuses.map((status) => (
                              <SelectItem key={status} value={status}>
                                 {ORDER_STATUS_LABELS[status]}
                              </SelectItem>
                           ))}
                        </SelectContent>
                     </Select>
                     <FormDescription>{t('statusHelp')}</FormDescription>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <FormField
               control={form.control}
               name="shippingTrackingNumber"
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>{t('trackingLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           disabled={loading || shipmentClosed}
                           placeholder={t('trackingPlaceholder')}
                           value={field.value}
                           onChange={field.onChange}
                        />
                     </FormControl>
                     <FormDescription>{t('trackingHelp')}</FormDescription>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <div className="flex flex-wrap items-center gap-2">
               {cancellable ? (
                  <Button
                     disabled={loading}
                     type="button"
                     variant="destructive"
                     onClick={() => {
                        setCancelOpen(true)
                     }}
                  >
                     لغو سفارش
                  </Button>
               ) : null}
               <Button
                  disabled={loading || shipmentClosed}
                  className="ms-auto"
                  type="submit"
               >
                  {commonT(SAVE_CHANGES)}
               </Button>
            </div>
            <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
               <DialogContent dir="rtl">
                  <DialogHeader>
                     <DialogTitle>لغو سفارش؟</DialogTitle>
                     <DialogDescription>
                        سفارش لغو می‌شود، موجودی و کد تخفیف آزاد می‌شوند و به
                        مشتری و همکاران اعلان می‌رود. این کار برگشت‌پذیر نیست.
                     </DialogDescription>
                  </DialogHeader>
                  <label
                     htmlFor="cancel-reason"
                     className="block text-sm font-medium"
                  >
                     دلیل لغو (اختیاری)
                     <Textarea
                        id="cancel-reason"
                        variant="muted"
                        className="mt-1 min-h-20 w-full"
                        value={cancelReason}
                        onChange={(event) => {
                           setCancelReason(event.target.value)
                        }}
                        maxLength={500}
                     />
                  </label>
                  <DialogFooter>
                     <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                           setCancelOpen(false)
                        }}
                     >
                        بازگشت
                     </Button>
                     <Button
                        type="button"
                        variant="destructive"
                        disabled={loading}
                        onClick={() => void onCancel()}
                     >
                        بله، لغو شود
                     </Button>
                  </DialogFooter>
               </DialogContent>
            </Dialog>
         </form>
      </Form>
   )
}

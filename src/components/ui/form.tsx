import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import * as LabelPrimitive from '@radix-ui/react-label'
import { Slot } from '@radix-ui/react-slot'
import * as React from 'react'
import {
   Controller,
   ControllerProps,
   FieldPath,
   FieldValues,
   FormProvider,
   useFormContext,
} from 'react-hook-form'

const FORM_FIELD_CONTEXT_ERROR =
   'useFormField should be used within <FormField>'
const FORM_ITEM_ID_SUFFIX = '-form-item'
const FORM_DESCRIPTION_ID_SUFFIX = '-form-item-description'
const FORM_MESSAGE_ID_SUFFIX = '-form-item-message'
const ARIA_ID_SEPARATOR = ' '
const FORM_ERROR_VARIANT = 'error'

const Form = FormProvider

interface FormFieldContextValue<
   TFieldValues extends FieldValues = FieldValues,
   TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
   name: TName
}

const FormFieldContext = React.createContext<FormFieldContextValue>(
   {} as FormFieldContextValue
)

const FormField = <
   TFieldValues extends FieldValues = FieldValues,
   TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
   ...props
}: ControllerProps<TFieldValues, TName>) => {
   return (
      <FormFieldContext.Provider value={{ name: props.name }}>
         <Controller {...props} />
      </FormFieldContext.Provider>
   )
}

const useFormField = () => {
   const fieldContext = React.useContext(FormFieldContext)
   const itemContext = React.useContext(FormItemContext)
   const { getFieldState, formState } = useFormContext()

   const fieldState = getFieldState(fieldContext.name, formState)

   /* `useFormContext()` above throws first when the provider is missing, so
      this guard is unreachable but kept for type narrowing. */
   /* v8 ignore next 3 */
   if (!fieldContext) {
      throw new Error(FORM_FIELD_CONTEXT_ERROR)
   }

   const { id } = itemContext

   return {
      id,
      name: fieldContext.name,
      formItemId: `${id}${FORM_ITEM_ID_SUFFIX}`,
      formDescriptionId: `${id}${FORM_DESCRIPTION_ID_SUFFIX}`,
      formMessageId: `${id}${FORM_MESSAGE_ID_SUFFIX}`,
      ...fieldState,
   }
}

interface FormItemContextValue {
   id: string
}

const FormItemContext = React.createContext<FormItemContextValue>(
   {} as FormItemContextValue
)

const FormItem = React.forwardRef<
   HTMLDivElement,
   React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => {
   const id = React.useId()

   return (
      <FormItemContext.Provider value={{ id }}>
         <div ref={ref} className={cn('space-y-2', className)} {...props} />
      </FormItemContext.Provider>
   )
})
FormItem.displayName = 'FormItem'

const FormLabel = React.forwardRef<
   React.ComponentRef<typeof LabelPrimitive.Root>,
   React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => {
   const { error, formItemId } = useFormField()

   return (
      <Label
         ref={ref}
         variant={error ? FORM_ERROR_VARIANT : undefined}
         className={className}
         htmlFor={formItemId}
         {...props}
      />
   )
})
FormLabel.displayName = 'FormLabel'

const FormControl = React.forwardRef<
   React.ComponentRef<typeof Slot>,
   React.ComponentPropsWithoutRef<typeof Slot>
>(({ ...props }, ref) => {
   const { error, formItemId, formDescriptionId, formMessageId } =
      useFormField()

   return (
      <Slot
         ref={ref}
         id={formItemId}
         aria-describedby={
            error
               ? `${formDescriptionId}${ARIA_ID_SEPARATOR}${formMessageId}`
               : formDescriptionId
         }
         aria-invalid={!!error}
         {...props}
      />
   )
})
FormControl.displayName = 'FormControl'

const FormDescription = React.forwardRef<
   HTMLParagraphElement,
   React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => {
   const { formDescriptionId } = useFormField()

   return (
      <p
         ref={ref}
         id={formDescriptionId}
         className={cn('text-sm text-muted-foreground', className)}
         {...props}
      />
   )
})
FormDescription.displayName = 'FormDescription'

const FormMessage = React.forwardRef<
   HTMLParagraphElement,
   React.HTMLAttributes<HTMLParagraphElement>
>(({ className, children, ...props }, ref) => {
   const { error, formMessageId } = useFormField()
   const body = error ? error.message : children

   if (!body) {
      return null
   }

   return (
      <p
         ref={ref}
         id={formMessageId}
         className={cn('text-sm font-medium text-destructive', className)}
         {...props}
      >
         {body}
      </p>
   )
})
FormMessage.displayName = 'FormMessage'

export {
   useFormField,
   Form,
   FormItem,
   FormLabel,
   FormControl,
   FormDescription,
   FormMessage,
   FormField,
}

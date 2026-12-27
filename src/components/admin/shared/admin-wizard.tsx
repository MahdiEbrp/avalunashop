'use client'

import { WizardStepper } from '@/components/admin/shared/wizard-stepper'
import { Button } from '@/components/admin/ui/button'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import * as React from 'react'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

export interface AdminWizardStep {
   id: string
   label: string
   content: React.ReactNode
   /** Gate for leaving this step forward; omit when nothing to validate. */
   validate?: () => Promise<boolean> | boolean
   hasError?: boolean
   /** Persian reason shown when «ادامه» is refused; a generic one is used otherwise. */
   validationMessage?: string
}

interface AdminWizardProps {
   steps: readonly AdminWizardStep[]
   /** Final submit button label (rendered type=submit on the last step). */
   submitLabel: string
   loading?: boolean
   /**
    * Settings forms gate saving on being dirty; that must not disable step
    * navigation the way `loading` does, so it is its own flag.
    */
   submitDisabled?: boolean
   /** Editing: every step clickable from the start. Creating: gated. */
   editMode?: boolean
   /** Extra footer content on the last step (e.g. delete). */
   footerExtra?: React.ReactNode
   /**
    * Controlled step, for forms that must jump back to the step a server
    * field error belongs to. Omit for the internal state.
    */
   stepIndex?: number
   onStepChange?: (index: number) => void
   className?: string
}

/**
 * Shared wizard shell for admin create/edit forms, modelled on the product
 * and banner wizards: sticky stepper, named next button («ادامه: …»),
 * validation gating on create, free step jumps on edit, review last step.
 * The surrounding <form> owns submission; this only navigates steps.
 */
export function AdminWizard({
   steps,
   submitLabel,
   loading = false,
   submitDisabled = false,
   editMode = false,
   footerExtra,
   stepIndex: controlledStep,
   onStepChange,
   className,
}: Readonly<AdminWizardProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const [internalStep, setInternalStep] = React.useState(0)
   const stepIndex = controlledStep ?? internalStep
   const setStepIndex = (index: number) => {
      setInternalStep(index)
      onStepChange?.(index)
   }
   const [furthest, setFurthest] = React.useState(
      editMode ? steps.length - 1 : 0
   )
   const [refusedStep, setRefusedStep] = React.useState<string | null>(null)
   const last = steps.length - 1
   const current = Math.min(stepIndex, last)

   const goto = (index: number) => {
      const next = Math.min(Math.max(index, 0), last)
      setStepIndex(editMode || next <= furthest ? next : furthest)
   }

   const advance = async () => {
      const step = steps[current]
      if (step.validate && !(await step.validate())) {
         /* Never refuse silently: the operator must see why «ادامه» did
            nothing, even when the form only returns a boolean. */
         setRefusedStep(step.id)
         return
      }
      setRefusedStep(null)
      const next = Math.min(current + 1, last)
      setFurthest((previous) => Math.max(previous, next))
      setStepIndex(next)
   }

   return (
      /* Enter-to-advance is a keyboard shortcut on the fields inside,
         not an interactive element of its own. */
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keyboard shortcut for inner fields, not an interactive element
      <div
         /* `grid-cols-1` is load-bearing, not decoration: a bare `grid`
            gets an implicit `auto` column, which sizes to the widest
            item's min-content — the stepper's nowrap pills. On a phone
            that column outgrows the container, `overflow-x-clip` then
            shears the excess off the left edge in RTL, and the inputs
            and «ادامه» button clip with it. `grid-cols-1` is
            `minmax(0, 1fr)`, so the track can never exceed the wizard. */
         className={cn(
            'grid w-full max-w-full min-w-0 grid-cols-1 gap-5 overflow-x-clip',
            className
         )}
         onKeyDown={(event) => {
            /* Enter inside a field would submit the whole form from an
               early step, skipping the review; treat it as «ادامه». */
            if (event.key !== 'Enter' || event.defaultPrevented) {
               return
            }
            const target = event.target as HTMLElement
            if (
               target.tagName === 'INPUT' &&
               (target as HTMLInputElement).type !== 'checkbox' &&
               (target as HTMLInputElement).type !== 'radio'
            ) {
               /* Only the final save button submits: Enter advances on
                  early steps and does nothing on the review step. */
               event.preventDefault()
               if (current < last) void advance()
            }
         }}
      >
         <WizardStepper
            steps={steps.map((step) => ({ id: step.id, label: step.label }))}
            current={current}
            errors={Object.fromEntries(
               steps.map((step) => [step.id, step.hasError === true])
            )}
            onSelect={goto}
            reachable={(index) => editMode || index <= furthest}
            label={t('wizardLabel')}
         />
         <p className="text-muted-foreground min-w-0 text-xs">
            {t('stepOf', {
               current: nf.format(current + 1),
               total: nf.format(steps.length),
            })}
         </p>
         {refusedStep === steps[current].id ? (
            <p
               role="alert"
               className="min-w-0 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
               {steps[current].validationMessage ?? t('stepIncomplete')}
            </p>
         ) : null}
         <section
            aria-label={steps[current].label}
            className="w-full max-w-full min-w-0 overflow-x-clip rounded-2xl bg-card p-4 shadow-sm sm:p-6 [&_dl]:min-w-0 [&_table]:max-w-full"
         >
            {steps[current].content}
         </section>
         <div className="flex w-full max-w-full min-w-0 flex-wrap items-center gap-3">
            {current > 0 ? (
               <Button
                  key="wizard-back"
                  type="button"
                  variant="outline"
                  className="max-w-full"
                  disabled={loading}
                  onClick={(event) => {
                     event.preventDefault()
                     goto(current - 1)
                  }}
               >
                  <ArrowRight className="size-4" aria-hidden />
                  {t('back')}
               </Button>
            ) : null}
            <div className="ms-auto flex max-w-full min-w-0 flex-wrap items-center gap-3">
               {current === last ? footerExtra : null}
               {current < last ? (
                  /* Distinct key from the submit button: without it React
                     reuses this DOM node, flips type to submit during the
                     click, and the browser submits the form (auto-save
                     past the review step). */
                  <Button
                     key="wizard-continue"
                     type="button"
                     className="max-w-full"
                     disabled={loading}
                     onClick={(event) => {
                        event.preventDefault()
                        void advance()
                     }}
                  >
                     {t('nextStep', { step: steps[current + 1].label })}
                     <ArrowLeft className="size-4" aria-hidden />
                  </Button>
               ) : (
                  <Button
                     key="wizard-submit"
                     type="submit"
                     className="max-w-full"
                     disabled={loading || submitDisabled}
                  >
                     {submitLabel}
                  </Button>
               )}
            </div>
         </div>
      </div>
   )
}

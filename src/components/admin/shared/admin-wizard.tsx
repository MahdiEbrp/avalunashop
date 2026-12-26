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
   const last = steps.length - 1
   const current = Math.min(stepIndex, last)

   const goto = (index: number) => {
      const next = Math.min(Math.max(index, 0), last)
      setStepIndex(editMode || next <= furthest ? next : furthest)
   }

   const advance = async () => {
      const step = steps[current]
      if (step.validate && !(await step.validate())) return
      const next = Math.min(current + 1, last)
      setFurthest((previous) => Math.max(previous, next))
      setStepIndex(next)
   }

   return (
      <div className={cn('grid min-w-0 gap-5', className)}>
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
         <p className="text-muted-foreground text-xs">
            {t('stepOf', {
               current: nf.format(current + 1),
               total: nf.format(steps.length),
            })}
         </p>
         <section
            aria-label={steps[current].label}
            className="min-w-0 rounded-2xl bg-card p-4 shadow-sm sm:p-6"
         >
            {steps[current].content}
         </section>
         <div className="flex flex-wrap items-center gap-3">
            {current > 0 ? (
               <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => {
                     goto(current - 1)
                  }}
               >
                  <ArrowRight className="size-4" aria-hidden />
                  {t('back')}
               </Button>
            ) : null}
            <div className="ms-auto flex flex-wrap items-center gap-3">
               {current === last ? footerExtra : null}
               {current < last ? (
                  <Button
                     type="button"
                     disabled={loading}
                     onClick={() => {
                        void advance()
                     }}
                  >
                     {t('nextStep', { step: steps[current + 1].label })}
                     <ArrowLeft className="size-4" aria-hidden />
                  </Button>
               ) : (
                  <Button type="submit" disabled={loading || submitDisabled}>
                     {submitLabel}
                  </Button>
               )}
            </div>
         </div>
      </div>
   )
}

'use client'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'

const MAPPING_JSON_EXAMPLE_KEY = 'mappingJsonExample'
const MAPPING_APPLIED_KEY = 'mappingApplied'
const MAPPING_VALIDATED_KEY = 'mappingValidated'
const POST_2 = 'Post' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const TIPAX = 'Tipax' as const
const CHAPAR = 'Chapar' as const
const EXPORT_FAILED_2 = 'EXPORT_FAILED' as const
const PAIR_COUNT = 2
const STRING_CONST_LINK_DOCUMENT_CR = 'a' as const
const IF_FILE_SIZE_1000000 = 1_000_000

export function CarrierMappings() {
   const t = useTranslations(MESSAGE_NAMESPACE.adminShipping)
   const [carrier, setCarrier] = useState<string>(POST_2)
   const [text, setText] = useState('')
   const [validated, setValidated] = useState(false)
   const [message, setMessage] = useState('')
   const [busy, setBusy] = useState(false)
   const [fileName, setFileName] = useState<string | null>(null)
   const fileInputRef = useRef<HTMLInputElement>(null)
   async function send(apply: boolean) {
      setBusy(true)
      try {
         const data = JSON.parse(text)
         if (data.carrierCode !== carrier) throw new Error(t('carrierMismatch'))
         const formatApiAdminShippingCityMappingsApplyLine31 = () => {
            const formatted =
               `/api/admin/shipping-city-mappings?apply=${apply}` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminShippingCityMappingsApplyLine31(),
            {
               method: HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: text,
            }
         )
         const result = await response.json()
         if (!response.ok) throw new Error(result.message)
         setValidated(!apply)
         setMessage(
            t(apply ? MAPPING_APPLIED_KEY : MAPPING_VALIDATED_KEY, {
               count: result.count,
            })
         )
      } catch (error) {
         setValidated(false)
         setMessage(
            error instanceof Error ? error.message : t('connectionError')
         )
      } finally {
         setBusy(false)
      }
   }
   return (
      <section className="space-y-3 rounded-xl border p-4">
         <h2 className="font-bold">{t('mappingsHeading')}</h2>
         <p className="text-sm text-muted-foreground">
            {t('mappingsDescription')}
         </p>
         <label>
            {t('carrierLabel')}{' '}
            <Select
               dir="rtl"
               value={carrier}
               onValueChange={(value) => {
                  setCarrier(value)
                  setText('')
                  setValidated(false)
               }}
            >
               <SelectTrigger
                  aria-label={t('carrierAria')}
                  className="h-10 w-auto min-w-40 border-0 bg-muted shadow-none focus:ring-0 focus:ring-offset-0 focus-visible:bg-accent data-[state=open]:bg-accent"
               >
                  <SelectValue />
               </SelectTrigger>
               <SelectContent>
                  {[POST_2, TIPAX, CHAPAR].map((entry) => (
                     <SelectItem key={entry} value={entry}>
                        {/* Persian name for the eye; the Latin code stays
                            visible because the JSON's carrierCode must
                            match it exactly. */}
                        {t(`carrier_${entry}`)} ({entry})
                     </SelectItem>
                  ))}
               </SelectContent>
            </Select>
         </label>
         <Button
            disabled={busy}
            onClick={() => {
               void (async () => {
                  setBusy(true)
                  try {
                     const formatApiAdminShippingCityMappingsCarrierCodeLine82 =
                        () => {
                           const formatted =
                              `/api/admin/shipping-city-mappings?carrierCode=${carrier}` as const
                           return formatted
                        }
                     const response = await fetch(
                        formatApiAdminShippingCityMappingsCarrierCodeLine82()
                     )
                     if (!response.ok) throw new Error(EXPORT_FAILED_2)
                     const data = await response.json()
                     const content = JSON.stringify(data, null, PAIR_COUNT)
                     setText(content)
                     setValidated(false)
                     const url = URL.createObjectURL(
                        new Blob([content], { type: JSON_CONTENT_TYPE })
                     )
                     const link = document.createElement(
                        STRING_CONST_LINK_DOCUMENT_CR
                     )
                     link.href = url
                     const formatCarrierCitiesJsonLine94 = () => {
                        const formatted = `${carrier}-cities.json` as const
                        return formatted
                     }
                     link.download = formatCarrierCitiesJsonLine94()
                     link.click()
                     URL.revokeObjectURL(url)
                  } catch {
                     setMessage(t('exportFailed'))
                  } finally {
                     setBusy(false)
                  }
               })()
            }}
         >
            {t('exportJson')}
         </Button>
         <div className="grid gap-2">
            <span>{t('importJson')}</span>
            {/* Native file box speaks the browser's language («No file
                chosen»); hide it behind a Persian button, same pattern as
                the product video field. */}
            <ControlInput
               ref={fileInputRef}
               type="file"
               accept=".json,application/json"
               className="hidden"
               aria-label={t('importJson')}
               disabled={busy}
               onChange={(event) => {
                  void (async () => {
                     const file = event.target.files?.[0]
                     event.target.value = ''
                     if (!file) return
                     if (file.size > IF_FILE_SIZE_1000000) {
                        setMessage(t('importTooLarge'))
                        return
                     }
                     setFileName(file.name)
                     setText(await file.text())
                     setValidated(false)
                  })()
               }}
            />
            <div className="flex items-center gap-3">
               <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
               >
                  {t('chooseFile')}
               </Button>
               <span className="text-sm text-muted-foreground">
                  {fileName ?? t('noFileChosen')}
               </span>
            </div>
         </div>
         <label className="grid gap-2">
            {t('mappingContent')}
            <ControlTextarea
               dir="ltr"
               rows={6}
               className="w-full rounded-lg border bg-background p-2"
               value={text}
               onChange={(event) => {
                  setText(event.target.value)
                  setValidated(false)
               }}
               placeholder={t.raw(MAPPING_JSON_EXAMPLE_KEY)}
            />
         </label>
         <div className="flex gap-3">
            <Button
               disabled={busy || !text}
               onClick={() => {
                  void send(false)
               }}
            >
               {t('validateOnly')}
            </Button>
            <Button
               disabled={busy || !validated}
               onClick={() => {
                  void send(true)
               }}
            >
               {t('saveMapping')}
            </Button>
         </div>
         {message ? <p role="status">{message}</p> : null}
      </section>
   )
}

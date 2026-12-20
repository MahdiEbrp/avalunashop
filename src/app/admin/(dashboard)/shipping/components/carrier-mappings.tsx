'use client'
import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { SelectField } from '@/components/ui/select-field'
import { useState } from 'react'

export function CarrierMappings() {
   const [carrier, setCarrier] = useState('Post')
   const [text, setText] = useState('')
   const [validated, setValidated] = useState(false)
   const [message, setMessage] = useState('')
   const [busy, setBusy] = useState(false)
   async function send(apply: boolean) {
      setBusy(true)
      try {
         const data = JSON.parse(text)
         if (data.carrierCode !== carrier)
            throw new Error('شرکت فایل با انتخاب شما یکسان نیست')
         const response = await fetch(
            `/api/admin/shipping-city-mappings?apply=${apply}`,
            {
               method: 'POST',
               headers: { 'content-type': 'application/json' },
               body: text,
            }
         )
         const result = await response.json()
         if (!response.ok) throw new Error(result.message)
         setValidated(!apply)
         setMessage(
            `${result.count} نگاشت: ${apply ? 'ذخیره شد' : 'اعتبارسنجی شد؛ هنوز ذخیره نشده'}`
         )
      } catch (error) {
         setValidated(false)
         setMessage(error instanceof Error ? error.message : 'خطای ارتباط')
      } finally {
         setBusy(false)
      }
   }
   return (
      <section className="space-y-3 rounded-xl border p-4">
         <h2 className="font-bold">نگاشت شهرهای شرکت حمل</h2>
         <p className="text-sm text-muted-foreground">
            کد آماری، کد شرکت حمل نیست. فایل باید کد مستند شرکت را با منبع ارائه
            کند. نبود نگاشت در روش واقعی خطای صریح دارد. ورود فایل ابتدا فقط
            اعتبارسنجی می‌شود و داده‌های قبلی را حذف نمی‌کند.
         </p>
         <label>
            شرکت{' '}
            <SelectField
               aria-label="شرکت حمل"
               value={carrier}
               onChange={(event) => {
                  setCarrier(event.target.value)
                  setText('')
                  setValidated(false)
               }}
            >
               {['Post', 'Tipax', 'Chapar'].map((entry) => (
                  <option key={entry}>{entry}</option>
               ))}
            </SelectField>
         </label>
         <Button
            disabled={busy}
            onClick={() => {
               void (async () => {
                  setBusy(true)
                  try {
                     const response = await fetch(
                        `/api/admin/shipping-city-mappings?carrierCode=${carrier}`
                     )
                     if (!response.ok) throw new Error('EXPORT_FAILED')
                     const data = await response.json()
                     const content = JSON.stringify(data, null, 2)
                     setText(content)
                     setValidated(false)
                     const url = URL.createObjectURL(
                        new Blob([content], { type: 'application/json' })
                     )
                     const link = document.createElement('a')
                     link.href = url
                     link.download = `${carrier}-cities.json`
                     link.click()
                     URL.revokeObjectURL(url)
                  } catch {
                     setMessage('دریافت فایل ناموفق بود')
                  } finally {
                     setBusy(false)
                  }
               })()
            }}
         >
            خروجی JSON
         </Button>
         <label className="grid gap-2">
            ورود فایل JSON
            <ControlInput
               type="file"
               accept=".json,application/json"
               disabled={busy}
               onChange={(event) => {
                  void (async () => {
                     const file = event.target.files?.[0]
                     if (!file) return
                     if (file.size > 1_000_000) {
                        setMessage('فایل بیش از حد بزرگ است')
                        return
                     }
                     setText(await file.text())
                     setValidated(false)
                  })()
               }}
            />
         </label>
         <label className="grid gap-2">
            محتوای نگاشت
            <ControlTextarea
               dir="ltr"
               rows={6}
               className="w-full rounded-lg border bg-background p-2"
               value={text}
               onChange={(event) => {
                  setText(event.target.value)
                  setValidated(false)
               }}
               placeholder={'{"version":1,"carrierCode":"Post","mappings":[]}'}
            />
         </label>
         <div className="flex gap-3">
            <Button
               disabled={busy || !text}
               onClick={() => {
                  void send(false)
               }}
            >
               اعتبارسنجی بدون ذخیره
            </Button>
            <Button
               disabled={busy || !validated}
               onClick={() => {
                  void send(true)
               }}
            >
               ثبت نگاشت اعتبارسنجی‌شده
            </Button>
         </div>
         {message ? <p role="status">{message}</p> : null}
      </section>
   )
}

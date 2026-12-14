import { ProductExtras } from '@/app/(store)/(routes)/products/[productId]/components/product-extras'
import { ProductFulfillmentFields } from '@/app/admin/(dashboard)/products/[productId]/components/steps/product-fulfillment-fields'
import { ProductVideoField } from '@/app/admin/(dashboard)/products/[productId]/components/steps/product-video-field'
import type { ProductFormValues } from '@/app/admin/(dashboard)/products/[productId]/components/wizard-schema'
import { Form } from '@/components/admin/ui/form'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useForm, useWatch } from 'react-hook-form'

import { resetBlobStub, uploadMock } from '../../stubs/vercel-blob'

function Harness() {
   const form = useForm<ProductFormValues>({
      defaultValues: {
         videoUrl: null,
         weightGrams: null,
         preparationDays: null,
         packagedWeightGrams: null,
      },
   })
   const values = useWatch({ control: form.control })
   return (
      <Form {...form}>
         <ProductFulfillmentFields form={form} disabled={false} />
         <ProductVideoField form={form} disabled={false} />
         <output data-testid="values">{JSON.stringify(values)}</output>
      </Form>
   )
}

beforeEach(() => {
   resetBlobStub()
})

it('edits and clears numeric product details', () => {
   render(<Harness />)
   const weight = screen.getByLabelText('وزن محصول (گرم)')
   fireEvent.change(weight, { target: { value: '200' } })
   expect(screen.getByTestId('values')).toHaveTextContent('"weightGrams":200')
   fireEvent.change(weight, { target: { value: '' } })
   expect(screen.getByTestId('values')).toHaveTextContent('"weightGrams":null')
})

it('uploads and removes a video', async () => {
   const url = `https://store.public.blob.vercel-storage.com/avalunashop/videos/${'a'.repeat(32)}.mp4`
   uploadMock.mockResolvedValue({ url })
   render(<Harness />)
   fireEvent.change(screen.getByLabelText('افزودن ویدئو'), {
      target: {
         files: [new File(['video'], 'demo.mp4', { type: 'video/mp4' })],
      },
   })
   await waitFor(() => {
      expect(screen.getByTestId('values')).toHaveTextContent(url)
   })
   expect(uploadMock).toHaveBeenCalledWith(
      expect.stringMatching(/^avalunashop\/videos\/[a-f0-9]{32}\.mp4$/),
      expect.any(File),
      expect.objectContaining({ multipart: true })
   )
   fireEvent.click(screen.getByRole('button', { name: 'حذف ویدئو' }))
   expect(screen.getByTestId('values')).toHaveTextContent('"videoUrl":null')
})

it('rejects non-video files before upload', async () => {
   render(<Harness />)
   fireEvent.change(screen.getByLabelText('افزودن ویدئو'), {
      target: { files: [new File(['bad'], 'bad.html', { type: 'text/html' })] },
   })
   expect(await screen.findByText(/آپلود ویدئو انجام نشد/)).toBeInTheDocument()
   expect(uploadMock).not.toHaveBeenCalled()
})

it('renders fulfillment information on the product page, including zero days', () => {
   render(
      <ProductExtras
         product={{
            preparationDays: 0,
            weightGrams: 200,
            packagedWeightGrams: 250,
         }}
      />
   )
   expect(screen.getByText('آماده ارسال')).toBeInTheDocument()
   expect(screen.getByText('وزن محصول: ۲۰۰ گرم')).toBeInTheDocument()
   expect(screen.getByText('وزن با بسته‌بندی: ۲۵۰ گرم')).toBeInTheDocument()
})

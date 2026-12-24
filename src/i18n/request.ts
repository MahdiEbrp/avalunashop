import messages from '@/message/fa.json'
import { getRequestConfig } from 'next-intl/server'

const PERSIAN_LANGUAGE = 'fa' as const

export default getRequestConfig(() => ({
   locale: PERSIAN_LANGUAGE,
   messages,
}))

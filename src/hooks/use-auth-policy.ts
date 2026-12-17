'use client'
import { useEffect, useState } from 'react'

export interface PublicAuthPolicy {
   loginEnabled: boolean
   emailLoginEnabled: boolean
   phoneLoginEnabled: boolean
   authBlockedMessage: string
}
export function useAuthPolicy() {
   const [policy, setPolicy] = useState<PublicAuthPolicy | null>(null)
   const [policyFailed, setPolicyFailed] = useState(false)
   useEffect(() => {
      const controller = new AbortController()
      fetch('/api/auth/policy', { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error('POLICY_UNAVAILABLE')
            setPolicy(await response.json())
         })
         .catch(() => {
            if (!controller.signal.aborted) setPolicyFailed(true)
         })
      return () => {
         controller.abort()
      }
   }, [])
   return { policy, policyFailed }
}

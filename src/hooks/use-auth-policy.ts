'use client'
import { useEffect, useState } from 'react'

const API_AUTH_POLICY_PATH = '/api/auth/policy' as const
const CODE_POLICY_UNAVAILABLE = 'POLICY_UNAVAILABLE' as const

export interface PublicAuthPolicy {
   loginEnabled: boolean
   signupEnabled: boolean
   emailLoginEnabled: boolean
   phoneLoginEnabled: boolean
   usernameLoginEnabled: boolean
   authBlockedMessage: string
}
export function useAuthPolicy() {
   const [policy, setPolicy] = useState<PublicAuthPolicy | null>(null)
   const [policyFailed, setPolicyFailed] = useState(false)
   useEffect(() => {
      const controller = new AbortController()
      fetch(API_AUTH_POLICY_PATH, { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error(CODE_POLICY_UNAVAILABLE)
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

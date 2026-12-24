'use client'

import { useState } from 'react'
import type { TokenCall } from '@/lib/contract'
import { submitCall } from '@/lib/wallet'

export type Submission =
  | { state: 'idle' }
  | { state: 'busy' }
  | { state: 'done'; hash: string }
  | { state: 'failed'; message: string }

/** Sends one call at a time and keeps its outcome for <SubmitStatus> */
export function useSubmit(onDone?: () => void) {
  const [submission, setSubmission] = useState<Submission>({ state: 'idle' })
  const submit = async (signer: string, call: TokenCall) => {
    setSubmission({ state: 'busy' })
    try {
      const { hash } = await submitCall(signer, call)
      setSubmission({ state: 'done', hash })
      onDone?.()
    } catch (error) {
      setSubmission({
        state: 'failed',
        message: error instanceof Error ? error.message : 'The call did not go through.',
      })
    }
  }
  return { submission, submit }
}

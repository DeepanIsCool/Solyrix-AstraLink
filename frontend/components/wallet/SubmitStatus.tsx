import { EXPLORER } from '@/lib/deployment'
import type { Submission } from './useSubmit'

export function SubmitStatus({ submission, done }: { submission: Submission; done: string }) {
  return (
    <p role="status" className={`min-h-6 text-small ${submission.state === 'failed' ? 'text-cancel' : ''}`}>
      {submission.state === 'busy' && 'Waiting for your signature, then for testnet.'}
      {submission.state === 'failed' && submission.message}
      {submission.state === 'done' && (
        <>
          {done}{' '}
          <a className="link" href={`${EXPLORER}/tx/${submission.hash}`}>
            See the transaction
          </a>
        </>
      )}
    </p>
  )
}

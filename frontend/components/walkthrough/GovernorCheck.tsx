'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { Stamp } from '@/components/Stamp'
import { explain } from '@/lib/errors'
import { reveal } from '@/lib/reveal'
import { useEarlyChoice } from '@/lib/useEarlyChoice'
import { CHECKS, findSignature, SIGNERS, type ProposalState, type SignerId } from '@/lib/walkthrough/cases'

interface Step {
  state: ProposalState
  /** Who gave the approval that ran the action */
  second: SignerId | null
  last: ReturnType<typeof findSignature> | null
}

const START: Step = { state: 'pending', second: null, last: null }

export function GovernorCheck() {
  const [step, setStep] = useState(START)
  const outcome = useRef<HTMLDivElement>(null)
  const { state, second, last } = step
  const frozen = state === 'executed'

  const startOver = (expired: boolean) => setStep({ ...START, state: expired ? 'expired' : 'pending' })
  const deadline = useEarlyChoice<HTMLInputElement>((box) => {
    if (box.checked) startOver(true)
  })

  const sign = (signer: SignerId) => {
    // A refused signature leaves the proposal as it was, which the contract test checks
    const answer = findSignature(state, signer)
    setStep(answer.code === 0 ? { state: 'executed', second: signer, last: answer } : { ...step, last: answer })
    reveal(outcome.current)
  }

  const transfer = findSignature(frozen ? 'executed' : 'pending', 'stranger').transferCode
  const stoppedAt = CHECKS.findIndex((check) => check.code === transfer) + 1

  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="sheet p-4 sm:p-6">
        <h3 className="text-title">Proposal: freeze the buyer’s account</h3>
        <p className="mt-1 text-small text-quiet">
          The accredited buyer in the US. Governor 1 proposed it, which counts as one approval.
        </p>
        <ul className="mt-4 border-t border-line">
          {SIGNERS.map(({ id, label }) => {
            const signed = id === 'one' || id === second
            return (
              <li key={id} className="flex min-h-[3.75rem] items-center justify-between gap-4 border-b border-line py-2">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {label}
                  {signed && (
                    <Stamp key={`${id}-${second}`} tone="stamp" run={id === second} order={id === 'one' ? 0 : 1}>
                      Approved
                    </Stamp>
                  )}
                </span>
                <Button quiet className="whitespace-nowrap" onClick={() => sign(id)} aria-label={`Sign as ${label.toLowerCase()}`}>
                  {id === 'one' ? 'Sign again' : 'Sign'}
                </Button>
              </li>
            )
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              ref={deadline}
              type="checkbox"
              autoComplete="off"
              className="h-[1.125rem] w-[1.125rem] accent-ink"
              checked={state === 'expired'}
              disabled={frozen}
              onChange={(event) => startOver(event.target.checked)}
            />
            <span className={frozen ? 'text-quiet' : ''}>The deadline has passed</span>
          </label>
          <button
            type="button"
            className="link min-h-11 disabled:text-quiet disabled:no-underline"
            disabled={step === START}
            onClick={() => setStep(START)}
          >
            Start again
          </button>
        </div>
      </div>

      <div ref={outcome} className="scroll-my-4">
        <div aria-live="polite" className="min-h-[8rem]">
          <h3 className="text-title">
            {!last ? 'Who signs next?' : last.code === 0 ? 'The account is frozen' : `Refused, error ${last.code}`}
          </h3>
          <p className="mt-2 max-w-text">
            {!last
              ? 'Pick a signature. Two different governors are needed, and the second one runs the action in the same call.'
              : last.code === 0
                ? 'The second approval ran the action in the same call. There is no separate step, and no way for one governor to do it alone.'
                : `${explain(last.code)} Nothing changed.`}
          </p>
        </div>
        <dl className="mt-4 border-t border-control">
          <Row term="Approvals counted">{frozen ? '2 of 2' : '1 of 2'}</Row>
          <Row term="The buyer’s account">{frozen ? 'Frozen' : 'Open'}</Row>
          <Row term="A transfer of 1,000 to it">{transfer === 0 ? 'Passes' : `Returned at check ${stoppedAt}`}</Row>
        </dl>
        <p className="mt-4 text-small text-quiet">
          Creating and destroying tokens, writing records, choosing the identity contract and the yield token, and halting
          trade all work this way. Paying in yield takes one governor, because it only spends their own money.
        </p>
      </div>
    </div>
  )
}

function Row({ term, children }: { term: string; children: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line py-1.5">
      <dt className="text-quiet">{term}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

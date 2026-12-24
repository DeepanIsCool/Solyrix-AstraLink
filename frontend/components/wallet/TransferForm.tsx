'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { Stamp } from '@/components/Stamp'
import type { CallResult } from '@/lib/contract'
import { CONTRACT_VERSION, DECIMALS, RECORDED, signingEnabled } from '@/lib/deployment'
import { explain } from '@/lib/errors'
import { parseUnits } from '@/lib/format'
import { reveal } from '@/lib/reveal'
import { SAMPLE_WALLETS } from '@/lib/samples'
import { useWallet } from '@/lib/wallet'
import { Field } from './Field'
import { SubmitStatus } from './SubmitStatus'
import { useSubmit } from './useSubmit'

type Transfer = { from: string; to: string; amount: bigint }
type Answer =
  | { state: 'none' | 'asking' | 'no-answer' }
  | { state: 'answered'; asked: Transfer; result: CallResult; run: number }

const NONE: Answer = { state: 'none' }

/** The first version used one error for "no record" and "record not marked verified" */
const sentence = (code: number) =>
  (CONTRACT_VERSION as number) < 2 && code === 1003
    ? 'One of these accounts has no compliance record, or its record is not marked as verified.'
    : explain(code)

export function TransferForm() {
  const wallet = useWallet((s) => s.address)
  const [typedFrom, setFrom] = useState<string | null>(null)
  const from = typedFrom ?? wallet ?? RECORDED.state.governors[0]
  const [to, setTo] = useState<string>(SAMPLE_WALLETS.b)
  const [amount, setAmount] = useState('1000')
  const [problems, setProblems] = useState<{ from?: string; to?: string; amount?: string }>({})
  // An answer counts only for the fields it was asked about: they can change while testnet is answering
  const fields = [from, to, amount].join(' ')
  const [latest, setLatest] = useState({ fields, answer: NONE })
  const answer = latest.fields === fields ? latest.answer : NONE
  const { submission, submit } = useSubmit()
  const outcome = useRef<HTMLElement>(null)

  const ask = async (event: React.FormEvent) => {
    event.preventDefault()
    const { dryRunTransfer, isAddress } = await import('@/lib/contract')
    const asked = { from: from.trim(), to: to.trim(), amount: parseUnits(amount, DECIMALS) }
    const found = {
      from: isAddress(asked.from) ? undefined : 'This is not a Stellar address.',
      to: isAddress(asked.to) ? undefined : to ? 'This is not a Stellar address.' : 'Enter the address to send to.',
      amount: typeof asked.amount === 'string' ? asked.amount : undefined,
    }
    setProblems(found)
    if (found.from || found.to || found.amount) return
    const settle = (reply: Answer) => setLatest((now) => (now.fields === fields ? { fields, answer: reply } : now))
    setLatest({ fields, answer: { state: 'asking' } })
    try {
      const transfer = asked as Transfer
      const result = await dryRunTransfer(transfer.from, transfer.to, transfer.amount)
      settle({ state: 'answered', asked: transfer, result, run: Date.now() })
    } catch {
      settle({ state: 'no-answer' })
    }
    reveal(outcome.current)
  }

  const edit = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => set(event.target.value)

  const accepted = answer.state === 'answered' && answer.result.ok
  const refused = answer.state === 'answered' && !answer.result.ok ? answer.result : null

  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form className="engraved" onSubmit={ask} noValidate>
        <div className="grid gap-4 p-4 sm:p-6">
          <h1 className="text-title">Try a transfer</h1>
          <Field label="From" value={from} onChange={edit(setFrom)} problem={problems.from} />
          <Field
            label="To"
            value={to}
            onChange={edit(setTo)}
            problem={problems.to}
            hint={to === SAMPLE_WALLETS.b ? 'A sample address without a compliance record. Any other address works too.' : undefined}
          />
          <Field label="Tokens" inputMode="decimal" value={amount} onChange={edit(setAmount)} problem={problems.amount} />
          <Button type="submit" disabled={answer.state === 'asking'}>
            Ask the contract
          </Button>
        </div>
      </form>
      <section ref={outcome} aria-live="polite" className="scroll-my-6">
        {answer.state === 'none' && (
          <>
            <h2 className="text-title">The contract answers, and nothing moves</h2>
            <p className="mt-2 max-w-text">
              The transfer is run by a testnet server against the deployed contract, without a signature and without being
              written to the ledger. Any address works, and no wallet is needed.
            </p>
          </>
        )}
        {answer.state === 'asking' && <p>Asking testnet.</p>}
        {answer.state === 'no-answer' && <p>Testnet did not answer. Try again in a minute.</p>}
        {answer.state === 'answered' && (
          <div key={answer.run}>
            <Stamp tone={accepted ? 'stamp' : 'cancel'} large run order={0}>
              {accepted ? 'Would pass' : 'Would be returned'}
            </Stamp>
            <p className="mt-5 max-w-text">
              {accepted
                ? 'The deployed contract accepts this transfer. It has not been made.'
                : refused?.code
                  ? `Error ${refused.code}. ${sentence(refused.code) ?? ''}`
                  : 'The contract stopped without giving a reason.'}
            </p>
          </div>
        )}
        {signingEnabled && answer.state === 'answered' && answer.result.ok && wallet === answer.asked.from && (
          <div className="mt-5 grid gap-2">
            <Button
              className="justify-self-start"
              disabled={submission.state === 'busy'}
              onClick={() => submit(wallet, { method: 'transfer', ...answer.asked })}
            >
              Sign and send
            </Button>
            <SubmitStatus submission={submission} done="The tokens moved." />
          </div>
        )}
      </section>
    </div>
  )
}

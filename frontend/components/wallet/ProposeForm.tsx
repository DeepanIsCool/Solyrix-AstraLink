'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/Button'
import { describeAction, JURISDICTIONS, STATUSES, type GovAction, type Jurisdiction, type Status } from '@/lib/actions'
import { DECIMALS, IDENTITY_CONTRACT_ID } from '@/lib/deployment'
import { parseUnits } from '@/lib/format'
import { Field } from './Field'
import { SubmitStatus } from './SubmitStatus'
import { useSubmit } from './useSubmit'

/** Seven days, at about five seconds a ledger */
const OPEN_FOR = 120_960

const KINDS = [
  { id: 'record', label: 'Write a compliance record' },
  { id: 'mint', label: 'Create tokens' },
  { id: 'burn', label: 'Destroy tokens' },
  { id: 'freeze', label: 'Freeze an account' },
  { id: 'unfreeze', label: 'Unfreeze an account' },
  { id: 'halt', label: 'Halt every transfer' },
  { id: 'reopen', label: 'Reopen transfers' },
  { id: 'identity', label: 'Choose the identity contract' },
  { id: 'yield', label: 'Choose the yield token' },
] as const
type Kind = (typeof KINDS)[number]['id']

const selectClass = 'min-h-11 w-full border border-control bg-white px-3'

export function ProposeForm({ governor, onDone }: { governor: string; onDone: () => void }) {
  const id = useId()
  const [kind, setKind] = useState<Kind>('record')
  const [address, setAddress] = useState('')
  const [amount, setAmount] = useState('')
  const [status, setStatus] = useState<Status>('Accredited')
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>('US')
  const [expires, setExpires] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [action, setAction] = useState<GovAction | null>(null)
  const { submission, submit } = useSubmit(onDone)

  const needsAddress = kind !== 'halt' && kind !== 'reopen'
  const needsAmount = kind === 'mint' || kind === 'burn'

  const build = async (): Promise<GovAction | string> => {
    const { isAddress } = await import('@/lib/contract')
    const who = address.trim()
    if (needsAddress && !isAddress(who)) return 'The address is not a Stellar address.'
    const units = parseUnits(amount, DECIMALS)
    if (needsAmount && typeof units === 'string') return units
    switch (kind) {
      case 'mint':
        return { type: 'Mint', address: who, amount: units as bigint }
      case 'burn':
        return { type: 'Burn', address: who, amount: units as bigint }
      case 'freeze':
      case 'unfreeze':
        return { type: 'SetFrozen', address: who, frozen: kind === 'freeze' }
      case 'halt':
      case 'reopen':
        return { type: 'SetTradingHalted', halted: kind === 'halt' }
      case 'identity':
        return { type: 'SetIdentityContract', address: who }
      case 'yield':
        return { type: 'SetYieldToken', address: who }
      case 'record':
        return {
          type: 'SetRecord',
          address: who,
          record: {
            // Only read when no identity contract is set, where a governor vouches for the person
            identityFlag: true,
            status,
            jurisdictions: [jurisdiction],
            accreditationExpiry: expires ? Math.floor(Date.parse(`${expires}T23:59:59Z`) / 1000) : 0,
          },
        }
    }
  }

  return (
    <form
      className="sheet mt-8 grid gap-4 p-4 sm:p-6"
      noValidate
      autoComplete="off"
      onChange={() => setAction(null)}
      onSubmit={async (event) => {
        event.preventDefault()
        const built = await build()
        setProblem(typeof built === 'string' ? built : null)
        setAction(typeof built === 'string' ? null : built)
      }}
    >
      <h3 className="text-title">Propose an action</h3>
      <div>
        <label htmlFor={`${id}-kind`} className="mb-1.5 block text-small text-quiet">
          Action
        </label>
        <select
          id={`${id}-kind`}
          className={selectClass}
          value={kind}
          onChange={(event) => {
            const next = event.target.value as Kind
            setKind(next)
            setAddress(next === 'identity' ? IDENTITY_CONTRACT_ID : '')
          }}
        >
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </div>
      {needsAddress && <Field label="Address" value={address} onChange={(event) => setAddress(event.target.value)} />}
      {needsAmount && (
        <Field label="Tokens" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      )}
      {kind === 'record' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${id}-status`} className="mb-1.5 block text-small text-quiet">
              Status
            </label>
            <select
              id={`${id}-status`}
              className={selectClass}
              value={status}
              onChange={(event) => setStatus(event.target.value as Status)}
            >
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-place`} className="mb-1.5 block text-small text-quiet">
              Jurisdiction
            </label>
            <select
              id={`${id}-place`}
              className={selectClass}
              value={jurisdiction}
              onChange={(event) => setJurisdiction(event.target.value as Jurisdiction)}
            >
              {JURISDICTIONS.map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          </div>
          <Field
            label="Expires (empty for never)"
            type="date"
            value={expires}
            onChange={(event) => setExpires(event.target.value)}
          />
        </div>
      )}
      <p role="alert" className="text-small text-cancel empty:hidden">
        {problem}
      </p>
      {!action ? (
        <Button type="submit" quiet className="justify-self-start">
          Check the proposal
        </Button>
      ) : (
        <div className="grid gap-3 border-t border-control pt-4">
          <p>
            <strong>{describeAction(action)}.</strong> Your signature is the first of two. The proposal stays open for about
            seven days.
          </p>
          <Button
            className="justify-self-start"
            disabled={submission.state === 'busy'}
            onClick={() =>
              submit(governor, { method: 'propose', proposer: governor, action, expiryLedgers: OPEN_FOR })
            }
          >
            Sign and propose
          </Button>
        </div>
      )}
      <SubmitStatus submission={submission} done="Proposed. Another governor can approve it now." />
    </form>
  )
}

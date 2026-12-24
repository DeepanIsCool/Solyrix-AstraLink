'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import { describeAction } from '@/lib/actions'
import type { Proposal } from '@/lib/contract'
import { CONTRACT_VERSION, signingEnabled, type TestnetState } from '@/lib/deployment'
import { shorten } from '@/lib/format'
import { useWallet } from '@/lib/wallet'
import { Facts } from './Facts'
import { ProposeForm } from './ProposeForm'
import { SubmitStatus } from './SubmitStatus'
import { useSubmit } from './useSubmit'

type Read = { state: 'asking' | 'no-answer' } | { state: 'read'; token: TestnetState; proposals: Proposal[] }

export function Governors() {
  const wallet = useWallet((s) => s.address)
  const [read, setRead] = useState<Read>({ state: 'asking' })

  const load = useCallback(async () => {
    try {
      const { readProposals, readTestnet } = await import('@/lib/contract')
      const [token, proposals] = await Promise.all([readTestnet(), readProposals()])
      setRead({ state: 'read', token, proposals })
    } catch {
      setRead({ state: 'no-answer' })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (read.state !== 'read') {
    if (read.state === 'asking') return <p role="status">Asking testnet.</p>
    return (
      <div role="status">
        <p>Testnet did not answer. It may be busy, or it may have been reset, which removes every contract.</p>
        <Button quiet className="mt-4" onClick={load}>
          Ask again
        </Button>
      </div>
    )
  }

  const { token, proposals } = read
  const governor = wallet !== null && token.governors.includes(wallet)

  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section>
        <h1 className="mb-4 text-title">The three governors</h1>
        <Facts
          rows={token.governors.map((address, i) => [
            `Governor ${i + 1}`,
            `${shorten(address)}${address === wallet ? ' (you)' : ''}`,
          ])}
        />
        {new Set(token.governors).size < token.governors.length && (
          <p className="mt-4 text-small">
            {new Set(token.governors).size === 1 ? 'All three' : 'Two of them'} are the same key. The new contract refuses to be
            deployed like this.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-title">Proposals</h2>
        {proposals.length === 0 ? (
          <p className="mt-3 max-w-text">
            {token.proposals === 0
              ? 'Nobody has proposed anything yet.'
              : `There are ${token.proposals}, stored in the first version’s form, which this page does not read.`}
          </p>
        ) : (
          <ul className="mt-4 border-t border-control">
            {proposals.map((proposal) => (
              <ProposalRow
                key={proposal.id}
                proposal={proposal}
                wallet={governor ? wallet : null}
                governors={token.governors}
                onDone={load}
              />
            ))}
          </ul>
        )}
        {signingEnabled && governor && <ProposeForm governor={wallet} onDone={load} />}
        {signingEnabled && !governor && (
          <p className="mt-6 text-small text-quiet">Connect a governor’s wallet to propose or approve.</p>
        )}
        {(CONTRACT_VERSION as number) < 2 && (
          <p className="mt-6 text-small text-quiet">
            Proposing and approving open here once the new contracts are deployed. The walk-through shows how they answer.
          </p>
        )}
      </section>
    </div>
  )
}

function ProposalRow({
  proposal,
  wallet,
  governors,
  onDone,
}: {
  proposal: Proposal
  wallet: string | null
  governors: string[]
  onDone: () => void
}) {
  const { submission, submit } = useSubmit(onDone)
  const names = proposal.approvals.map((address) => `Governor ${governors.indexOf(address) + 1}`).join(' and ')
  const open = !proposal.executed && !proposal.expired
  return (
    <li className="border-b border-line py-3">
      <p>
        <span className="text-quiet">{proposal.id}.</span> {describeAction(proposal.action)}
      </p>
      <p className="text-small text-quiet">
        {proposal.executed ? 'Done' : proposal.expired ? 'Expired' : 'Needs one more approval'}. Approved by {names}.
      </p>
      {open && wallet && !proposal.approvals.includes(wallet) && (
        <div className="mt-2 grid gap-2">
          <Button
            quiet
            className="justify-self-start"
            disabled={submission.state === 'busy'}
            onClick={() => submit(wallet, { method: 'approve_proposal', governor: wallet, id: proposal.id })}
          >
            Approve and run
          </Button>
          <SubmitStatus submission={submission} done="Approved, and the action ran." />
        </div>
      )}
    </li>
  )
}

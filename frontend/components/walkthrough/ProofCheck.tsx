'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { Choice } from '@/components/Choice'
import { Stamp } from '@/components/Stamp'
import { explain } from '@/lib/errors'
import { shorten } from '@/lib/format'
import { checkBinding, NULLIFIER_SEED, signalHash } from '@/lib/identity/binding'
import { SAMPLE_WALLETS } from '@/lib/samples'
import { reveal } from '@/lib/reveal'
import { findIdentityCall } from '@/lib/walkthrough/cases'

type Wallet = keyof typeof SAMPLE_WALLETS
interface Case {
  person: 1 | 2
  madeFor: Wallet
  sentFor: Wallet
  revoked: boolean
}

const FIRST: Case = { person: 1, madeFor: 'a', sentFor: 'b', revoked: false }
const name = (wallet: Wallet) => `Wallet ${wallet.toUpperCase()}`

/** Two outcomes, in order: the relayer compares, then the identity contract decides */
function decide(c: Case) {
  // This is the relayer's own function, running here on a made-up proof
  const fault = checkBinding(
    { signalHash: signalHash(SAMPLE_WALLETS[c.madeFor]), nullifierSeed: String(NULLIFIER_SEED), nullifier: String(c.person) },
    SAMPLE_WALLETS[c.sentFor]
  )
  return { fault, contract: fault ? null : findIdentityCall({ revoked: c.revoked, wallet: c.sentFor, person: c.person }) }
}

export function ProofCheck() {
  const [choice, setChoice] = useState(FIRST)
  const [sent, setSent] = useState<{ choice: Case; run: number } | null>({ choice: FIRST, run: 0 })
  const runs = useRef(0)
  const outcome = useRef<HTMLDivElement>(null)

  const change = (part: Partial<Case>) => {
    setChoice((now) => ({ ...now, ...part }))
    setSent(null)
  }

  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        aria-label="Sample identity proof"
        // The answer beside it starts afresh with the page, so the browser must not fill old choices back in
        autoComplete="off"
        className="sheet grid gap-5 p-4 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault()
          runs.current += 1
          setSent({ choice, run: runs.current })
          reveal(outcome.current)
        }}
      >
        <p className="text-small text-quiet">
          Sample values. No Aadhaar data is used, and no real proof is checked on this page. Wallet A already belongs to
          person 1.
        </p>
        <Choice
          legend="The proof was made by"
          value={choice.person}
          onChange={(person) => change({ person })}
          options={[
            { value: 1, label: 'Person 1' },
            { value: 2, label: 'Person 2' },
          ]}
        />
        <Choice
          legend="with this wallet connected"
          value={choice.madeFor}
          onChange={(madeFor) => change({ madeFor })}
          options={(['a', 'b'] as const).map((value) => ({ value, label: name(value) }))}
        />
        <Choice
          legend="and is sent to the relayer for"
          value={choice.sentFor}
          onChange={(sentFor) => change({ sentFor })}
          options={(['a', 'b'] as const).map((value) => ({ value, label: name(value) }))}
        />
        <Choice
          legend="Wallet A’s identity token"
          value={choice.revoked}
          onChange={(revoked) => change({ revoked })}
          options={[
            { value: false, label: 'Valid' },
            { value: true, label: 'Revoked' },
          ]}
        />
        <Button type="submit">Send the proof</Button>
      </form>
      <div ref={outcome} className="scroll-my-4">
        <Outcome sent={sent?.choice ?? null} run={sent?.run ?? 0} />
      </div>
    </div>
  )
}

/** The heading and sentence for an outcome */
function words(sent: Case | null): [heading: string, sentence: string | null] {
  if (!sent) return ['The proof has changed', 'Send it to see who accepts it.']
  const { fault, contract } = decide(sent)
  if (fault || !contract) {
    return [
      'Refused by the relayer',
      'The proof names another wallet. Changing the name inside it would break the proof, so copying someone else’s proof is no use.',
    ]
  }
  if (contract.code !== 0) return [`Refused by the identity contract, error ${contract.code}`, explain(contract.code)]
  return [
    `${name(sent.sentFor)} is recorded for person ${sent.person}`,
    sent.sentFor === 'a'
      ? 'The same proof again changes nothing, and is not an error.'
      : 'This is a new person with a new wallet, so both are free.',
  ]
}

/** `run` is a key on the list only. The live region has to stay in place to be read out. */
function Outcome({ sent, run }: { sent: Case | null; run: number }) {
  const [heading, sentence] = words(sent)
  return (
    <>
      <div aria-live="polite" className="min-h-[7rem]">
        <h3 className="text-title">{heading}</h3>
        <p className="mt-2 max-w-text">{sentence}</p>
      </div>
      {sent && <Steps key={run} sent={sent} run={run > 0} />}
    </>
  )
}

function Steps({ sent, run }: { sent: Case; run: boolean }) {
  const { fault, contract } = decide(sent)
  const recorded = contract?.code === 0
  const holds = contract ?? { aHolds: !sent.revoked, bHolds: false }
  return (
    <dl className="mt-4 border-t border-control">
      <Hash term="Wallet in the proof" wallet={sent.madeFor} />
      <Hash term="Wallet it was sent for" wallet={sent.sentFor} />
      <Result term="The relayer: same wallet?">
        {fault ? (
          <Stamp tone="cancel" large run={run} order={0}>
            Returned
          </Stamp>
        ) : (
          <Stamp tone="stamp" run={run} order={0}>
            Passed
          </Stamp>
        )}
      </Result>
      <Result term="The contract: one person, one wallet?">
        {fault ? (
          <span className="whitespace-nowrap text-small text-quiet">Not reached</span>
        ) : recorded ? (
          <Stamp tone="stamp" run={run} order={2}>
            Passed
          </Stamp>
        ) : (
          <Stamp tone="cancel" large run={run} order={2}>
            Returned
          </Stamp>
        )}
      </Result>
      <Result term="Identity tokens afterwards">
        <span className="font-semibold">
          {holds.aHolds && holds.bHolds ? 'A and B' : holds.aHolds ? 'A only' : holds.bHolds ? 'B only' : 'None'}
        </span>
      </Result>
    </dl>
  )
}

function Hash({ term, wallet }: { term: string; wallet: Wallet }) {
  const hash = signalHash(SAMPLE_WALLETS[wallet])
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-2">
      <dt className="text-quiet">{term}</dt>
      <dd className="text-right">
        <span className="font-semibold">{name(wallet)}</span>
        <span className="block text-small text-quiet">
          {shorten(SAMPLE_WALLETS[wallet])}, hash {hash.slice(0, 4)}…{hash.slice(-4)}
        </span>
      </dd>
    </div>
  )
}

function Result({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-line py-1.5">
      <dt className="text-quiet">{term}</dt>
      <dd>{children}</dd>
    </div>
  )
}

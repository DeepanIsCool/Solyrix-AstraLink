'use client'

import { useEffect, useRef, useState } from 'react'
import {
  CONTRACT_VERSION,
  EXPLORER,
  IDENTITY_CONTRACT_ID,
  RECORDED,
  TOKEN_CONTRACT_ID,
  type TestnetState,
} from '@/lib/deployment'
import { shorten } from '@/lib/format'

type Read = { from: 'asking' } | { from: 'testnet' | 'record'; state: TestnetState }

/** Reads the deployed token when the panel comes into view. No wallet, no key. */
export function TestnetPanel() {
  const panel = useRef<HTMLDivElement>(null)
  const [read, setRead] = useState<Read>({ from: 'asking' })

  useEffect(() => {
    let left = false
    const watcher = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return
        watcher.disconnect()
        try {
          const { readTestnet } = await import('@/lib/contract')
          const tooLong = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 12_000))
          const state = await Promise.race([readTestnet(), tooLong])
          if (!left) setRead({ from: 'testnet', state })
        } catch {
          if (!left) setRead({ from: 'record', state: RECORDED.state })
        }
      },
      { rootMargin: '200px' }
    )
    watcher.observe(panel.current!)
    return () => {
      left = true
      watcher.disconnect()
    }
  }, [])

  const state = read.from === 'asking' ? null : read.state
  const different = state && new Set(state.governors).size

  return (
    <div ref={panel} className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="sheet p-4 sm:p-6" aria-busy={!state}>
        <p aria-live="polite" className="text-small text-quiet">
          {read.from === 'asking'
            ? 'Asking testnet.'
            : read.from === 'testnet'
              ? 'Read from testnet just now.'
              : `Testnet did not answer. This is what it held on ${RECORDED.date}.`}
        </p>
        <dl className="mt-3 border-t border-line">
          <Row term="Token">{state && `${state.name} (${state.symbol})`}</Row>
          <Row term="Supply">{state?.supply}</Row>
          <Row term="Governors">
            {state &&
              (different === state.governors.length
                ? `${different} different addresses`
                : `${state.governors.length} places, ${different === 1 ? 'all the same address' : `${different} different addresses`}`)}
          </Row>
          <Row term="Proposals ever made">{state && String(state.proposals)}</Row>
          <Row term="Identity contract in use">
            {state && (state.identityContract ? shorten(state.identityContract) : 'None set')}
          </Row>
        </dl>
        <p className="mt-4 text-small">
          On stellar.expert:{' '}
          <a className="link" href={`${EXPLORER}/contract/${TOKEN_CONTRACT_ID}`}>
            token contract
          </a>
          ,{' '}
          <a className="link" href={`${EXPLORER}/contract/${IDENTITY_CONTRACT_ID}`}>
            identity contract
          </a>
          .
        </p>
      </div>

      {(CONTRACT_VERSION as number) < 2 ? (
        <div className="max-w-text">
          <h3 className="text-title">These are the first version, and the rules above are not in them</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-control">
            <li>One governor key is enough for every action. A second approval only marks the proposal as done.</li>
            <li>The relayer could not check a proof, and the identity contract does not record whose proof it was.</li>
            <li>
              <code className="font-sans font-semibold">transfer_from</code> accepts a negative amount, which moves tokens
              out of an account that did not sign.
            </li>
            <li>Yield can be claimed twice by moving the tokens after a deposit.</li>
          </ul>
          <p className="mt-3">
            All four are fixed in this repository, with tests. The fixed contracts are not on testnet yet, so the wallet
            tools on this site do not sign anything.
          </p>
        </div>
      ) : (
        <div className="max-w-text">
          <h3 className="text-title">These contracts follow the rules above</h3>
          <p className="mt-3">
            They were built from the source in this repository. With Freighter set to testnet, the wallet tools can send real
            calls to them.
          </p>
        </div>
      )}
    </div>
  )
}

function Row({ term, children }: { term: string; children: string | null | undefined }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-6 border-b border-line py-1.5">
      <dt className="text-quiet">{term}</dt>
      <dd className="text-right font-semibold">
        {children ?? <span className="inline-block h-3 w-24 bg-line" aria-hidden="true" />}
      </dd>
    </div>
  )
}

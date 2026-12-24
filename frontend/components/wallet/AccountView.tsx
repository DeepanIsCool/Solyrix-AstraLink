'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import type { AccountState } from '@/lib/contract'
import { DECIMALS, RECORDED, signingEnabled } from '@/lib/deployment'
import { formatUnits } from '@/lib/format'
import { useWallet } from '@/lib/wallet'
import { Facts } from './Facts'
import { Field } from './Field'
import { SubmitStatus } from './SubmitStatus'
import { useSubmit } from './useSubmit'

type Lookup = { of: string } & ({ state: 'asking' | 'no-answer' } | { state: 'read'; account: AccountState })

const ISSUER = RECORDED.state.governors[0]

export function AccountView() {
  const wallet = useWallet((s) => s.address)
  const [text, setText] = useState(ISSUER)
  const [problem, setProblem] = useState<string | null>(null)
  const [lookup, setLookup] = useState<Lookup>({ of: ISSUER, state: 'asking' })

  const read = useCallback(async (address: string) => {
    const { isAddress, readAccount } = await import('@/lib/contract')
    if (!isAddress(address)) {
      setProblem('This is not a Stellar address. One starts with G or C and has 56 characters.')
      return
    }
    setProblem(null)
    setLookup({ of: address, state: 'asking' })
    try {
      const account = await readAccount(address)
      setLookup((now) => (now.of === address ? { of: address, state: 'read', account } : now))
    } catch {
      setLookup((now) => (now.of === address ? { of: address, state: 'no-answer' } : now))
    }
  }, [])

  useEffect(() => {
    const address = wallet ?? ISSUER
    setText(address)
    read(address)
  }, [wallet, read])

  const { submission, submit } = useSubmit(() => read(lookup.of))
  const account = lookup.state === 'read' ? lookup.account : null
  const mine = wallet !== null && lookup.of === wallet

  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          read(text.trim())
        }}
      >
        <h1 className="text-title">Look up an account</h1>
        <Field
          label="Testnet address"
          value={text}
          onChange={(event) => setText(event.target.value)}
          problem={problem}
          hint="It starts with the token’s issuer. Connect a wallet to see your own."
        />
        <Button type="submit" className="justify-self-start">
          Look up
        </Button>
      </form>

      <section aria-live="polite" className="sheet p-4 sm:p-6">
        <h2 className="text-title">{mine ? 'Your account' : lookup.of === ISSUER ? 'The issuer' : 'This account'}</h2>
        <p className="mb-4 mt-1 text-small text-quiet [overflow-wrap:anywhere]">{lookup.of}</p>
        {lookup.state === 'asking' && <p>Asking testnet.</p>}
        {lookup.state === 'no-answer' && (
          <p>Testnet did not answer. It may be busy, or it may have been reset, which removes every contract.</p>
        )}
        {account && (
          <>
            <Facts
              rows={[
                ['Tokens', formatUnits(account.balance, DECIMALS)],
                ['Frozen', account.frozen ? 'Yes' : 'No'],
                ['Identity token', account.identityToken ? 'Yes' : 'No'],
                ['Compliance record', account.record ? account.record.status : 'None'],
                ...(account.record
                  ? ([
                      ['Jurisdiction', account.record.jurisdictions.join(', ') || 'None'],
                      ['Accreditation expires', expiry(account.record.accreditationExpiry)],
                    ] as const)
                  : []),
                ['Yield to claim', formatUnits(account.pendingYield, DECIMALS)],
              ]}
            />
            {signingEnabled && mine && account.pendingYield > 0n && (
              <div className="mt-4 grid gap-2">
                <Button
                  className="justify-self-start"
                  disabled={submission.state === 'busy'}
                  onClick={() => submit(wallet, { method: 'claim_yield', user: wallet })}
                >
                  Claim yield
                </Button>
                <SubmitStatus submission={submission} done="The yield was paid." />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}

function expiry(seconds: number): string {
  if (seconds === 0) return 'Never'
  return new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

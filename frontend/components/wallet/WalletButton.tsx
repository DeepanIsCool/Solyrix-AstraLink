'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import { shorten } from '@/lib/format'
import { useWallet } from '@/lib/wallet'

export function WalletButton() {
  const { address, problem, connect, resume, disconnect } = useWallet()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    resume().catch(() => {})
  }, [resume])

  return (
    <div className="flex flex-wrap items-center gap-y-2">
      {address ? (
        <>
          <span className="mr-4 font-semibold">{shorten(address)}</span>
          <button type="button" className="link min-h-11 text-small" onClick={disconnect}>
            Forget this wallet
          </button>
        </>
      ) : (
        <Button
          quiet
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await connect().finally(() => setBusy(false))
          }}
        >
          Connect Freighter
        </Button>
      )}
      <p role="status" className={`text-small text-cancel ${problem ? 'ml-4' : ''}`}>
        {problem}
        {problem?.includes('not installed') && (
          <>
            {' '}
            <a className="link" href="https://www.freighter.app/">
              Get Freighter
            </a>
          </>
        )}
      </p>
    </div>
  )
}

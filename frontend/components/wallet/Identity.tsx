'use client'

import dynamic from 'next/dynamic'
import { signingEnabled } from '@/lib/deployment'
import { useWallet } from '@/lib/wallet'

const ProveIdentity = dynamic(() => import('./ProveIdentity'), {
  ssr: false,
  loading: () => <p>Loading the proof library.</p>,
})

const STEPS = [
  'You connect a wallet and load a test Aadhaar QR code. It stays in your browser.',
  'The browser makes a proof that the code is signed by the test authority. Your wallet’s address is part of the proof.',
  'The relayer checks the proof, that it names your wallet, and that it was made for this app.',
  'The relayer signs and pays for one call. The identity contract records your wallet, or refuses if the same person already has one.',
]

export function Identity() {
  const wallet = useWallet((s) => s.address)
  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section>
        <h1 className="text-title">How a wallet gets an identity token</h1>
        <ol className="mt-4 max-w-text border-t border-control">
          {STEPS.map((step, i) => (
            <li key={step} className="grid grid-cols-[2rem_minmax(0,1fr)] border-b border-line py-3">
              <span className="text-quiet">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 max-w-text text-small text-quiet">
          What reaches the ledger is the wallet and one number. The number is the same every time this person makes a proof
          for this app, and does not say who they are.
        </p>
      </section>
      <section className="sheet p-4 sm:p-6">
        <h2 className="text-title">Get one</h2>
        <div className="mt-3">
          {!signingEnabled ? (
            <p>
              Not possible yet. The identity contract on testnet is the first version, which does not record whose proof it
              was, so the relayer is switched off.
            </p>
          ) : !wallet ? (
            <p>Connect Freighter first. The proof has to name a wallet.</p>
          ) : (
            <ProveIdentity wallet={wallet} />
          )}
        </div>
      </section>
    </div>
  )
}

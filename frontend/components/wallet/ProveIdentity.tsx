'use client'

/**
 * Makes an Anon Aadhaar proof for the connected wallet and sends it to the relayer.
 * Loaded only when it is used, because the library behind it is large.
 */
import { AnonAadhaarProvider, LaunchProveModal, useAnonAadhaar } from '@anon-aadhaar/react'
import { useEffect, useRef, useState } from 'react'
import { EXPLORER } from '@/lib/deployment'
import { NULLIFIER_SEED, walletSignal } from '@/lib/identity/binding'

const ARTIFACTS = 'https://anon-aadhaar-artifacts.s3.eu-central-1.amazonaws.com/v2.0.0'

type Relayed =
  | { state: 'idle' | 'sending' }
  | { state: 'recorded'; hash: string }
  | { state: 'refused'; error: string }

export default function ProveIdentity({ wallet }: { wallet: string }) {
  return (
    <AnonAadhaarProvider
      _useTestAadhaar
      _appName="AstraLink"
      _artifactslinks={{
        zkey_url: `${ARTIFACTS}/circuit_final.zkey`,
        vkey_url: `${ARTIFACTS}/vkey.json`,
        wasm_url: `${ARTIFACTS}/aadhaar-verifier.wasm`,
      }}
    >
      <Prove key={wallet} wallet={wallet} />
    </AnonAadhaarProvider>
  )
}

function Prove({ wallet }: { wallet: string }) {
  const [aadhaar, ask] = useAnonAadhaar()
  const [relayed, setRelayed] = useState<Relayed>({ state: 'idle' })
  const sent = useRef<string | null>(null)
  const proof = aadhaar.status === 'logged-in' ? aadhaar.anonAadhaarProofs[NULLIFIER_SEED] : undefined

  useEffect(() => {
    if (!proof || sent.current === proof.pcd) return
    sent.current = proof.pcd
    setRelayed({ state: 'sending' })
    fetch('/api/verify-aadhaar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proof, wallet }),
    })
      .then(async (response) => {
        const body = await response.json()
        setRelayed(
          response.ok ? { state: 'recorded', hash: body.hash } : { state: 'refused', error: body.error }
        )
      })
      .catch(() => setRelayed({ state: 'refused', error: 'The relayer did not answer. Try again later.' }))
  }, [proof, wallet])

  return (
    <div className="grid justify-items-start gap-3">
      {proof ? (
        <button type="button" className="link min-h-11" onClick={() => ask({ type: 'logout' })}>
          Forget this proof and make a new one
        </button>
      ) : (
        <LaunchProveModal
          nullifierSeed={NULLIFIER_SEED}
          signal={walletSignal(wallet)}
          buttonTitle="Make a test proof for this wallet"
          buttonStyle={{
            minHeight: '2.75rem',
            borderRadius: 0,
            border: '1px solid #0E3B32',
            background: '#0E3B32',
            color: '#F9FCFA',
            fontWeight: 600,
          }}
        />
      )}
      <p role="status" className={relayed.state === 'refused' ? 'text-cancel' : ''}>
        {aadhaar.status === 'logging-in' && 'Making the proof in this browser. This can take several minutes.'}
        {relayed.state === 'sending' && 'The relayer is checking the proof.'}
        {relayed.state === 'refused' && relayed.error}
        {relayed.state === 'recorded' && (
          <>
            Recorded. This wallet now holds an identity token.{' '}
            <a className="link" href={`${EXPLORER}/tx/${relayed.hash}`}>
              See the transaction
            </a>
          </>
        )}
      </p>
    </div>
  )
}

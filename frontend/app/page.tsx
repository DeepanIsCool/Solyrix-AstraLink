import Link from 'next/link'
import type { ReactNode } from 'react'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { GovernorCheck } from '@/components/walkthrough/GovernorCheck'
import { ProofCheck } from '@/components/walkthrough/ProofCheck'
import { Rules } from '@/components/walkthrough/Rules'
import { TestnetPanel } from '@/components/walkthrough/TestnetPanel'
import { TransferSlip } from '@/components/walkthrough/TransferSlip'
import { CONTRACT_VERSION } from '@/lib/deployment'

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 sm:px-8">
        <div className="grid items-end gap-x-12 gap-y-4 pb-9 pt-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:pt-8">
          <h1 className="text-display">A token that checks both sides before it moves</h1>
          <div className="max-w-text">
            <p>
              AstraLink is a prototype on Stellar testnet of a token that stands for a real asset. Fill in the slip and
              present it. The answers were recorded by running this repository’s contracts on sample identities. No wallet is
              needed and nothing is sent.
            </p>
            {(CONTRACT_VERSION as number) < 2 && (
              <p className="mt-3">
                Testnet still holds{' '}
                <Link className="link" href="/#testnet">
                  the first version
                </Link>
                , where one governor can act alone and nothing ties a proof to a wallet.
              </p>
            )}
          </div>
        </div>
        <TransferSlip />

        <Part title="One governor cannot act alone" intro="Three governors look after the token. Whatever one of them wants to do to it or to an account, a second one has to agree.">
          <GovernorCheck />
        </Part>
        <Part
          title="A proof works for one wallet"
          intro="An identity token comes from an Anon Aadhaar proof: it shows that someone holds a signed identity document without saying who they are. The relayer and the identity contract each check one thing."
        >
          <ProofCheck />
        </Part>
        <Part id="testnet" title="What is on testnet now">
          <TestnetPanel />
        </Part>
        <Part id="rules" title="Where each rule lives, and the limits">
          <Rules />
        </Part>
      </main>
      <SiteFooter />
    </>
  )
}

function Part({ id, title, intro, children }: { id?: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-20 scroll-mt-8 sm:mt-28">
      <h2 className="text-section">{title}</h2>
      {intro && <p className="mt-3 max-w-text">{intro}</p>}
      <div className="mt-7">{children}</div>
    </section>
  )
}

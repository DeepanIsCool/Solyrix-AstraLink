import Link from 'next/link'
import type { ReactNode } from 'react'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { Tabs } from '@/components/wallet/Tabs'
import { WalletButton } from '@/components/wallet/WalletButton'
import { signingEnabled } from '@/lib/deployment'

export default function WalletToolsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-4 pt-5">
          <p className="font-serif text-section font-medium">Wallet tools</p>
          <WalletButton />
        </div>
        <Tabs />
        {!signingEnabled && (
          <aside aria-label="Signing is switched off" className="mt-6 border-l-4 border-cancel bg-sheet px-4 py-3 sm:px-5">
            <p>
              <strong>Signing is switched off.</strong> The contracts on testnet are the first version, and their rules
              differ from this source. These pages only read.{' '}
              <Link className="link" href="/">
                See the rules in the walk-through
              </Link>{' '}
              or{' '}
              <Link className="link" href="/#testnet">
                what is on testnet
              </Link>
              .
            </p>
          </aside>
        )}
        <div className="mt-9">{children}</div>
      </main>
      <SiteFooter />
    </>
  )
}

import Link from 'next/link'
import { REPOSITORY } from '@/lib/deployment'

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-24 max-w-page px-4 pb-10 sm:px-8">
      <p className="border-t border-control pt-5 text-small text-quiet">
        A prototype on Stellar testnet. It has not been audited, and nothing here is an offer to sell or buy anything.{' '}
        <Link className="link" href={REPOSITORY}>
          Source on GitHub
        </Link>
        , MIT licence.
      </p>
    </footer>
  )
}

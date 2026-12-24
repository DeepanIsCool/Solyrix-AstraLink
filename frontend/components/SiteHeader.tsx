import Link from 'next/link'
import { REPOSITORY } from '@/lib/deployment'

const LINKS = [
  { href: '/#testnet', label: 'On testnet' },
  { href: '/#rules', label: 'Rules and limits' },
  { href: '/dashboard', label: 'Wallet tools' },
  { href: REPOSITORY, label: 'Source' },
]

export function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-page flex-wrap items-baseline justify-between gap-x-8 gap-y-1 px-4 py-4 sm:px-8">
      <Link href="/" className="font-mark text-[1.75rem] leading-none">
        AstraLink
      </Link>
      <nav aria-label="Site">
        <ul className="-mx-2 flex flex-wrap">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link href={href} className="inline-block px-2 py-2 text-small underline-offset-4 hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

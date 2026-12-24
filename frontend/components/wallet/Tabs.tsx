'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const PAGES = [
  { href: '/dashboard', label: 'Account' },
  { href: '/dashboard/transfer', label: 'Transfer' },
  { href: '/dashboard/governors', label: 'Governors' },
  { href: '/dashboard/identity', label: 'Identity' },
]

export function Tabs() {
  const path = usePathname()
  return (
    <nav aria-label="Wallet tools">
      <ul className="flex flex-wrap justify-between border-b border-control text-small sm:justify-start sm:gap-x-1 sm:text-base">
        {PAGES.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={path === href ? 'page' : undefined}
              className="-mb-px inline-block border-b-4 border-transparent forced-colors:mb-0 forced-colors:border-[color:Canvas] px-1.5 py-2.5 sm:px-3 hover:border-line aria-[current=page]:border-ink aria-[current=page]:font-semibold"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

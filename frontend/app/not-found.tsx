import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 pt-8 sm:px-8">
        <h1 className="text-section">There is no page at this address</h1>
        <p className="mt-3 max-w-text">
          You can fill in a sample transfer slip in{' '}
          <Link className="link" href="/">
            the walk-through
          </Link>
          .
        </p>
      </main>
      <SiteFooter />
    </>
  )
}

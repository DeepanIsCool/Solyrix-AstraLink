import type { Metadata } from 'next'
import { Identity } from '@/components/wallet/Identity'

export const metadata: Metadata = { title: 'Identity' }

export default function IdentityPage() {
  return <Identity />
}

import type { Metadata } from 'next'
import { Governors } from '@/components/wallet/Governors'

export const metadata: Metadata = { title: 'Governors' }

export default function GovernorsPage() {
  return <Governors />
}

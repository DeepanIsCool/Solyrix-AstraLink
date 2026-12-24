import type { Metadata } from 'next'
import { TransferForm } from '@/components/wallet/TransferForm'

export const metadata: Metadata = { title: 'Transfer' }

export default function TransferPage() {
  return <TransferForm />
}

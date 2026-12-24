/**
 * Looks up what the contracts answered for each choice on the walk-through.
 *
 * `cases.json` is written by `cargo test` (contracts/rwa-token/src/walkthrough.rs),
 * which runs every case through both contracts. There are no rules in this file, only
 * the words around them.
 */
import cases from './cases.json' with { type: 'json' }

export const CONTRACT_VERSION: number = cases.contractVersion

export type BuyerId = 'us' | 'sg' | 'uae' | 'noIdentity' | 'noRecord' | 'expired' | 'notAccredited' | 'frozen'
export type SignerId = 'one' | 'two' | 'three' | 'stranger'
export type ProposalState = 'pending' | 'executed' | 'expired'

export const BUYERS: ReadonlyArray<{ id: BuyerId; label: string; note: string }> = [
  { id: 'us', label: 'Accredited buyer', note: 'US' },
  { id: 'sg', label: 'Qualified fund', note: 'Singapore' },
  { id: 'uae', label: 'Accredited buyer', note: 'UAE' },
  { id: 'noIdentity', label: 'No identity token', note: 'has a record' },
  { id: 'noRecord', label: 'No compliance record', note: 'has an identity token' },
  { id: 'expired', label: 'Accreditation expired', note: 'US' },
  { id: 'notAccredited', label: 'Not accredited', note: 'US' },
  { id: 'frozen', label: 'Frozen account', note: 'US' },
]

export const AMOUNTS = [1_000, 60_000, 150_000] as const
export const EARLIER = [0, 60_000] as const

export const SIGNERS: ReadonlyArray<{ id: SignerId; label: string }> = [
  { id: 'one', label: 'Governor 1' },
  { id: 'two', label: 'Governor 2' },
  { id: 'three', label: 'Governor 3' },
  { id: 'stranger', label: 'Someone else' },
]

const LABELS: Record<string, string> = {
  open: 'Trading is open',
  frozen: 'Neither account is frozen',
  record: 'Both have a compliance record',
  identity: 'Both hold an identity token',
  expiry: 'No accreditation has expired',
  accredited: 'The buyer is accredited',
  place: 'The buyer’s jurisdiction is on the list',
  holding: 'The sender has held long enough',
  ownership: 'The buyer stays within 10% of all tokens',
  daily: 'The sender stays within 100,000 a day',
  balance: 'The sender has the tokens',
}

export const CHECKS = cases.checks.map((check) => ({ ...check, label: LABELS[check.id] }))

export interface SlipChoice {
  to: BuyerId
  amount: number
  earlier: number
  halted: boolean
}

export function findSlip(choice: SlipChoice) {
  const found = cases.slips.filter(
    (s) =>
      s.to === choice.to &&
      s.amount === choice.amount &&
      s.earlier === choice.earlier &&
      s.halted === choice.halted
  )
  if (found.length !== 1) throw new Error(`${found.length} records for ${JSON.stringify(choice)}`)
  return found[0]
}

export function findSignature(state: ProposalState, signer: SignerId) {
  const found = cases.governors.find((g) => g.state === state && g.signer === signer)
  if (!found) throw new Error(`No record for ${signer} on a ${state} proposal`)
  return found
}

/** Wallet A was recorded for person 1 beforehand, and perhaps revoked since */
export function findIdentityCall(call: { revoked: boolean; wallet: 'a' | 'b'; person: 1 | 2 }) {
  const name =
    call.wallet === 'a'
      ? call.person === 1
        ? 'sameAgain'
        : 'newPersonSameWallet'
      : call.person === 1
        ? 'samePersonNewWallet'
        : 'newPersonNewWallet'
  const found = cases.identity.find((i) => i.revoked === call.revoked && i.call === name)
  if (!found) throw new Error(`No record for ${name}`)
  return found
}

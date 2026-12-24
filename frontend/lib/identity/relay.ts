/**
 * The relayer's decisions, without its network or its key.
 *
 * `issue` is the only step that reads the relayer's key, and it runs last. The route
 * passes in the real steps; the tests pass in fakes.
 */
import { explain } from '../errors.ts'
import { checkBinding, nullifierToBytes, walletKey, type BindingFault } from './binding.ts'

export interface Proof {
  groth16Proof: unknown
  pubkeyHash: string
  timestamp: string
  nullifierSeed: string
  nullifier: string
  signalHash: string
  ageAbove18: string
  gender: string
  pincode: string
  state: string
}

export type Issued = { ok: true; hash: string } | { ok: false; code: number | null }

export interface RelayDeps {
  contractVersion: number
  verifyProof(proof: Proof): Promise<boolean>
  issue(wallet: string, nullifier: Uint8Array): Promise<Issued>
}

export interface RelayAnswer {
  status: number
  body: { hash: string } | { reason: string; error: string }
}

const NUMBERS = [
  'pubkeyHash',
  'timestamp',
  'nullifierSeed',
  'nullifier',
  'signalHash',
  'ageAbove18',
  'gender',
  'pincode',
  'state',
] as const

const BINDING: Record<BindingFault, string> = {
  'other-wallet': 'This proof was made for another wallet. Make a new one with this wallet connected.',
  'no-wallet': 'This proof does not name a wallet. Make a new one with your wallet connected.',
  'other-app': 'This proof was made for another app.',
  'bad-nullifier': 'The proof is not in the expected form.',
}

const refuse = (status: number, reason: string, error: string): RelayAnswer => ({
  status,
  body: { reason, error },
})

/** The proof inside what the browser library hands over, or null if anything is missing */
function parseProof(serialized: unknown): Proof | null {
  try {
    const { proof } = JSON.parse((serialized as { pcd: string }).pcd)
    const isNumber = (value: unknown) => typeof value === 'string' && /^(0|[1-9]\d{0,77})$/.test(value)
    if (!NUMBERS.every((field) => isNumber(proof[field]))) return null
    if (typeof proof.groth16Proof !== 'object' || proof.groth16Proof === null) return null
    return proof
  } catch {
    return null
  }
}

export async function relay(request: unknown, deps: RelayDeps): Promise<RelayAnswer> {
  if (deps.contractVersion < 2) {
    return refuse(
      503,
      'not-deployed',
      'The relayer is switched off. The identity contract on testnet is the first version, which does not record who a proof belongs to.'
    )
  }

  const { proof: serialized, wallet } = (request ?? {}) as { proof?: unknown; wallet?: unknown }
  const proof = parseProof(serialized)
  if (!proof) return refuse(400, 'bad-request', 'The proof is missing or not in the expected form.')
  if (typeof wallet !== 'string' || !walletKey(wallet)) {
    return refuse(400, 'bad-request', 'The wallet address is not a valid Stellar address.')
  }

  const fault = checkBinding(proof, wallet)
  if (fault) return refuse(fault === 'bad-nullifier' ? 400 : 403, fault, BINDING[fault])
  if (!(await deps.verifyProof(proof))) {
    return refuse(401, 'not-valid', 'The proof did not verify against the Anon Aadhaar test key.')
  }

  try {
    const issued = await deps.issue(wallet, nullifierToBytes(proof.nullifier)!)
    if (issued.ok) return { status: 200, body: { hash: issued.hash } }
    const sentence = issued.code === null ? null : explain(issued.code)
    if (sentence) return refuse(409, 'refused-by-contract', sentence)
  } catch {
    // The route logs the cause. The caller only learns that it was not recorded.
  }
  return refuse(502, 'not-recorded', 'The proof is valid, but it could not be recorded on testnet. Try again later.')
}

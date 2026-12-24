/**
 * Ties an Anon Aadhaar proof to one wallet, one app and one person.
 *
 * The page asks for a proof over the wallet's public key (the "signal"). The proof
 * then carries a hash of that key, which cannot be changed without making a new
 * proof. The relayer compares it with the wallet it was asked to record.
 *
 * This file has no server or browser dependencies: the relayer runs it, and so does
 * the walk-through.
 */
import { keccak_256 } from '@noble/hashes/sha3'

/**
 * Any number an app picks for itself. The same person gets a different nullifier in
 * an app with a different seed. This one is the letters "astra".
 */
export const NULLIFIER_SEED = 0x6173747261

/** Order of the field the circuit works in. Every number in a proof is below it. */
const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n

/** What the library writes when a page asks for a proof without a signal: hash(1) */
const HASH_OF_NO_SIGNAL = '10010552857485068401460384516712912466659718519570795790728634837432493097374'

export type BindingFault = 'other-wallet' | 'no-wallet' | 'other-app' | 'bad-nullifier'

export interface BoundFields {
  signalHash: string
  nullifierSeed: string
  nullifier: string
}

/** The 32-byte key inside a G… address, or null if it is not a valid one */
export function walletKey(address: string): Uint8Array | null {
  if (!/^G[A-Z2-7]{55}$/.test(address)) return null
  const bytes = new Uint8Array(35)
  let buffer = 0
  let bits = 0
  let at = 0
  for (const char of address) {
    buffer = (buffer << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes[at++] = (buffer >> bits) & 0xff
    }
    buffer &= (1 << bits) - 1
  }
  // The last two bytes are a CRC16 checksum over the rest, so a typing mistake is caught
  let crc = 0
  for (const byte of bytes.subarray(0, 33)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
  }
  crc &= 0xffff
  const valid = bytes[0] === 6 << 3 && bytes[33] === (crc & 0xff) && bytes[34] === crc >> 8
  return valid ? bytes.slice(1, 33) : null
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

function keyOrThrow(address: string): Uint8Array {
  const key = walletKey(address)
  if (!key) throw new Error('Not a Stellar wallet address')
  return key
}

/** What the page passes to Anon Aadhaar as `signal`: the wallet's key as a hex number */
export function walletSignal(address: string): string {
  return `0x${toHex(keyOrThrow(address))}`
}

/** The hash Anon Aadhaar puts in a proof for that signal: keccak256, cut to fit the field */
export function signalHash(address: string): string {
  return (BigInt(`0x${toHex(keccak_256(keyOrThrow(address)))}`) >> 3n).toString()
}

/**
 * The nullifier as the 32 bytes the identity contract stores.
 *
 * Only the plain decimal form below the field order is accepted. Otherwise one
 * person could write the same number two ways and count as two people.
 */
export function nullifierToBytes(nullifier: string): Uint8Array | null {
  if (!/^[1-9]\d{0,77}$/.test(nullifier)) return null
  const value = BigInt(nullifier)
  if (value >= FIELD) return null
  const hex = value.toString(16).padStart(64, '0')
  return Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16))
}

/** Null when the proof was made for this wallet in this app, otherwise what is wrong */
export function checkBinding(proof: BoundFields, wallet: string): BindingFault | null {
  if (proof.signalHash === HASH_OF_NO_SIGNAL) return 'no-wallet'
  if (proof.signalHash !== signalHash(wallet)) return 'other-wallet'
  if (proof.nullifierSeed !== String(NULLIFIER_SEED)) return 'other-app'
  if (!nullifierToBytes(proof.nullifier)) return 'bad-nullifier'
  return null
}

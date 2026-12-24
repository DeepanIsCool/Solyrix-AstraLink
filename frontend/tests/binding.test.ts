import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hash } from '@anon-aadhaar/core'
import { Keypair, StrKey } from '@stellar/stellar-sdk'
import {
  checkBinding,
  nullifierToBytes,
  NULLIFIER_SEED,
  signalHash,
  walletKey,
  walletSignal,
} from '../lib/identity/binding.ts'

const A = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey()
const B = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2)).publicKey()
const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n

const proofFor = (wallet: string) => ({
  signalHash: signalHash(wallet),
  nullifierSeed: String(NULLIFIER_SEED),
  nullifier: '123456789',
})

test('a wallet address decodes to the same key as the Stellar SDK gives', () => {
  for (let i = 0; i < 50; i++) {
    const address = Keypair.random().publicKey()
    assert.equal(Buffer.from(walletKey(address)!).toString('hex'), StrKey.decodeEd25519PublicKey(address).toString('hex'))
  }
})

test('mistyped, secret, contract and empty addresses are not wallets', () => {
  const swapped = A.slice(0, -1) + (A.endsWith('A') ? 'B' : 'A')
  const contract = StrKey.encodeContract(Buffer.alloc(32, 9))
  const secret = StrKey.encodeEd25519SecretSeed(Buffer.alloc(32, 9))
  for (const bad of [swapped, contract, secret, '', 'G', A.toLowerCase(), A + 'A', A.replace(/.$/, '1')]) {
    assert.equal(walletKey(bad), null, bad)
  }
})

test('the signal hash is the one Anon Aadhaar puts in the proof', () => {
  for (const wallet of [A, B, Keypair.random().publicKey()]) {
    assert.equal(signalHash(wallet), hash(walletSignal(wallet)))
  }
  // A key that starts with zero bytes must not lose them
  const zeros = StrKey.encodeEd25519PublicKey(Buffer.concat([Buffer.alloc(3), Buffer.alloc(29, 7)]))
  assert.equal(signalHash(zeros), hash(walletSignal(zeros)))
})

test('a proof made for this wallet is accepted', () => {
  assert.equal(checkBinding(proofFor(A), A), null)
})

test('a proof made for another wallet is refused', () => {
  assert.equal(checkBinding(proofFor(A), B), 'other-wallet')
})

test('a proof that names no wallet is refused', () => {
  // The library hashes the number 1 when a page passes no signal. The first version did that.
  assert.equal(checkBinding({ ...proofFor(A), signalHash: hash(1) }, A), 'no-wallet')
})

test('a proof made for another app is refused', () => {
  assert.equal(checkBinding({ ...proofFor(A), nullifierSeed: '1234567890' }, A), 'other-app')
})

test('a nullifier becomes 32 bytes, and has only one accepted form', () => {
  assert.equal(Buffer.from(nullifierToBytes('255')!).toString('hex'), 'ff'.padStart(64, '0'))
  assert.equal(nullifierToBytes((FIELD - 1n).toString())!.length, 32)
  // The same number written as n + field order would look like a different person
  for (const bad of [FIELD.toString(), (FIELD + 255n).toString(), '0', '-1', '0x10', '1.5', '', '0255']) {
    assert.equal(nullifierToBytes(bad), null, bad)
  }
  assert.equal(checkBinding({ ...proofFor(A), nullifier: (FIELD + 5n).toString() }, A), 'bad-nullifier')
})

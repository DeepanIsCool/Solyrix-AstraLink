import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hash } from '@anon-aadhaar/core'
import { Keypair } from '@stellar/stellar-sdk'
import { nullifierToBytes, NULLIFIER_SEED, signalHash } from '../lib/identity/binding.ts'
import { relay, type RelayDeps } from '../lib/identity/relay.ts'

const A = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey()
const B = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2)).publicKey()

const proof = (over: Record<string, unknown> = {}) => ({
  groth16Proof: { pi_a: ['1', '2', '1'], pi_b: [['1', '2'], ['3', '4'], ['1', '0']], pi_c: ['1', '2', '1'], protocol: 'groth16', curve: 'bn128' },
  pubkeyHash: '15134874015316324267425466444584014077184337590635665158241104437045239495873',
  timestamp: '1700000000',
  nullifierSeed: String(NULLIFIER_SEED),
  nullifier: '987654321',
  signalHash: signalHash(A),
  ageAbove18: '0',
  gender: '0',
  pincode: '0',
  state: '0',
  ...over,
})

/** What the browser library hands over: the proof as a string inside an object */
const serialized = (over?: Record<string, unknown>) => ({
  type: 'anon-aadhaar',
  pcd: JSON.stringify({ type: 'anon-aadhaar', id: 'x', claim: { signalHash: signalHash(B) }, proof: proof(over) }),
})

function fakes(over: Partial<RelayDeps> = {}) {
  const calls: string[] = []
  const issued: Array<{ wallet: string; nullifier: Uint8Array }> = []
  const deps: RelayDeps = {
    contractVersion: 2,
    verifyProof: async () => (calls.push('verify'), true),
    issue: async (wallet, nullifier) => {
      calls.push('issue') // the only step that reads the relayer's key
      issued.push({ wallet, nullifier })
      return { ok: true, hash: 'abc' }
    },
    ...over,
  }
  return { deps, calls, issued }
}

test('a valid proof for this wallet is recorded with its nullifier', async () => {
  const { deps, calls, issued } = fakes()
  const res = await relay({ proof: serialized(), wallet: A }, deps)
  assert.deepEqual(res, { status: 200, body: { hash: 'abc' } })
  assert.deepEqual(calls, ['verify', 'issue'])
  assert.deepEqual(issued, [{ wallet: A, nullifier: nullifierToBytes('987654321')! }])
})

test('every refusal comes before the key is read, with a 4xx and a reason', async () => {
  const cases: Array<[string, unknown, number, string]> = [
    ['another wallet', { proof: serialized(), wallet: B }, 403, 'other-wallet'],
    ['no wallet in the proof', { proof: serialized({ signalHash: hash(1) }), wallet: A }, 403, 'no-wallet'],
    ['another app', { proof: serialized({ nullifierSeed: '1234567890' }), wallet: A }, 403, 'other-app'],
    ['a second spelling of the nullifier', { proof: serialized({ nullifier: '0987654321' }), wallet: A }, 400, 'bad-request'],
    ['no body', null, 400, 'bad-request'],
    ['no proof', { wallet: A }, 400, 'bad-request'],
    ['a proof that is not JSON', { proof: { type: 'anon-aadhaar', pcd: '{' }, wallet: A }, 400, 'bad-request'],
    ['a proof without a field', { proof: serialized({ timestamp: undefined }), wallet: A }, 400, 'bad-request'],
    ['a field that is not a number', { proof: serialized({ gender: { a: 1 } }), wallet: A }, 400, 'bad-request'],
    ['a bad address', { proof: serialized(), wallet: 'G'.repeat(56) }, 400, 'bad-request'],
  ]
  for (const [name, body, status, reason] of cases) {
    const { deps, calls } = fakes()
    const res = await relay(body, deps)
    assert.equal(res.status, status, name)
    assert.equal((res.body as { reason: string }).reason, reason, name)
    assert.deepEqual(calls, [], name)
  }
})

test('the claim beside the proof is ignored, because nothing proves it', async () => {
  // serialized() puts wallet B in the claim. Only the signal hash inside the proof counts.
  const { deps, calls } = fakes()
  assert.equal((await relay({ proof: serialized(), wallet: B }, deps)).status, 403)
  assert.deepEqual(calls, [])
})

test('a proof that does not verify is refused before the key is read', async () => {
  const { deps, calls } = fakes({ verifyProof: async () => false })
  const res = await relay({ proof: serialized(), wallet: A }, deps)
  assert.equal(res.status, 401)
  assert.deepEqual(calls, [])
})

test('against the first contracts the relayer is off and says why', async () => {
  const { deps, calls } = fakes({ contractVersion: 1 })
  const res = await relay({ proof: serialized(), wallet: A }, deps)
  assert.equal(res.status, 503)
  assert.match((res.body as { error: string }).error, /first version/)
  assert.deepEqual(calls, [])
})

test('a refusal by the identity contract is passed on as a sentence', async () => {
  const { deps } = fakes({ issue: async () => ({ ok: false, code: 5001 }) })
  const res = await relay({ proof: serialized(), wallet: A }, deps)
  assert.equal(res.status, 409)
  assert.match((res.body as { error: string }).error, /already has a wallet/)
})

test('a failure on the relayer side does not leak its message', async () => {
  const { deps } = fakes({ issue: async () => { throw new Error('secret detail') } })
  const res = await relay({ proof: serialized(), wallet: A }, deps)
  assert.equal(res.status, 502)
  assert.doesNotMatch(JSON.stringify(res.body), /secret detail/)
})

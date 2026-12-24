import assert from 'node:assert/strict'
import { test } from 'node:test'
import { signAndSend, type SubmitDeps } from '../lib/submit.ts'

function fakes(over: Partial<SubmitDeps> = {}) {
  const calls: string[] = []
  const deps: SubmitDeps = {
    signingEnabled: true,
    sign: async (xdr) => (calls.push(`sign ${xdr}`), 'signed'),
    send: async (xdr) => (calls.push(`send ${xdr}`), { status: 'PENDING', hash: 'h1' }),
    get: async () => (calls.push('get'), { status: 'SUCCESS' }),
    wait: async () => void calls.push('wait'),
    ...over,
  }
  return { deps, calls }
}

test('the signed transaction is sent, and success waits for the network', async () => {
  const answers = ['NOT_FOUND', 'NOT_FOUND', 'SUCCESS']
  const { deps, calls } = fakes({ get: async () => ({ status: answers.shift()! }) })
  assert.deepEqual(await signAndSend('unsigned', deps), { hash: 'h1' })
  assert.deepEqual(calls, ['sign unsigned', 'send signed', 'wait', 'wait', 'wait'])
})

test('nothing is signed while signing is off', async () => {
  const { deps, calls } = fakes({ signingEnabled: false })
  await assert.rejects(signAndSend('unsigned', deps), /switched off/)
  assert.deepEqual(calls, [])
})

test('declining in the wallet sends nothing', async () => {
  const { deps, calls } = fakes({ sign: async () => null })
  await assert.rejects(signAndSend('unsigned', deps), /not signed/)
  assert.deepEqual(calls, [])
})

for (const status of ['ERROR', 'TRY_AGAIN_LATER', 'DUPLICATE']) {
  test(`${status} from the network is not a success`, async () => {
    const { deps, calls } = fakes({ send: async () => ({ status, hash: 'h1' }) })
    await assert.rejects(signAndSend('unsigned', deps), /did not accept/)
    assert.ok(!calls.includes('get'))
  })
}

test('a transaction that fails on the ledger is not a success', async () => {
  const { deps } = fakes({ get: async () => ({ status: 'FAILED' }) })
  await assert.rejects(signAndSend('unsigned', deps), /failed on the ledger/)
})

test('no answer in time is reported as unknown, with the hash', async () => {
  const { deps } = fakes({ get: async () => ({ status: 'NOT_FOUND' }) })
  await assert.rejects(signAndSend('unsigned', deps), /h1/)
})

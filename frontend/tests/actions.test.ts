import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { scValToNative } from '@stellar/stellar-sdk'
import { actionToScVal, describeAction, parseAction, type GovAction } from '../lib/actions.ts'

const { actions } = JSON.parse(
  readFileSync(new URL('../lib/walkthrough/cases.json', import.meta.url), 'utf8')
) as { actions: Array<{ action: string; address: string; xdr: string }> }

/** The same values as `actions()` in contracts/rwa-token/src/walkthrough.rs */
const build = (address: string): Record<string, GovAction> => ({
  Mint: { type: 'Mint', address, amount: 5_000000n },
  Burn: { type: 'Burn', address, amount: 7_000000n },
  SetFrozen: { type: 'SetFrozen', address, frozen: true },
  SetRecord: {
    type: 'SetRecord',
    address,
    record: {
      identityFlag: false,
      status: 'Qualified',
      jurisdictions: ['SG', 'EU'],
      accreditationExpiry: 1_900_000_000,
    },
  },
  SetIdentityContract: { type: 'SetIdentityContract', address },
  SetTradingHalted: { type: 'SetTradingHalted', halted: true },
  SetYieldToken: { type: 'SetYieldToken', address },
})

test('each governor action is encoded as the contract encodes it', () => {
  assert.equal(actions.length, 7)
  for (const { action, address, xdr } of actions) {
    assert.equal(actionToScVal(build(address)[action]).toXDR('hex'), xdr, action)
  }
})

test('an action read back from the contract is the one that was sent', () => {
  for (const { action, address } of actions) {
    const sent = build(address)[action]
    assert.deepEqual(parseAction(scValToNative(actionToScVal(sent))), sent)
    assert.match(describeAction(sent), /^[A-Z].*[^.]$/)
  }
})

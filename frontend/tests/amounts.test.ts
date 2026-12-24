import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nativeToScVal, scValToNative } from '@stellar/stellar-sdk'
import { formatUnits, MAX_UNITS, parseUnits, shorten } from '../lib/format.ts'

test('amounts survive the round trip', () => {
  for (const [text, units] of [['1', 1_000000n], ['0.000001', 1n], ['1000.5', 1000_500000n], ['100000', 100_000_000000n]] as const) {
    assert.equal(parseUnits(text, 6), units)
  }
  assert.equal(formatUnits(1_000_000_000000n, 6), '1,000,000')
  assert.equal(formatUnits(1_500000n, 6), '1.5')
  assert.equal(formatUnits(1n, 6), '0.000001')
  assert.equal(formatUnits(0n, 6), '0')
})

test('an amount that is not a positive number with six decimals is refused', () => {
  // The first version turned "-5" into -5,000,000 units and cut off a seventh decimal in silence
  for (const bad of ['', '0', '-5', '1e3', '1,000', '0.0000001', 'abc', '.', '1.2.3', ' ']) {
    assert.match(String(parseUnits(bad, 6)), /above zero/, bad)
  }
})

test('an amount past the largest i128 is refused, because the SDK would sign another number', () => {
  const encoded = (units: bigint) => scValToNative(nativeToScVal(units, { type: 'i128' }))
  const largest = '170141183460469231731687303715884.105727'
  assert.equal(parseUnits(largest, 6), MAX_UNITS)
  assert.equal(encoded(MAX_UNITS), MAX_UNITS)

  // 2^128 units and five tokens. Encoded, it is five tokens.
  const wraps = '340282366920938463463374607431773.211456'
  assert.equal(encoded(BigInt(wraps.replace('.', ''))), 5_000000n)
  for (const bad of ['170141183460469231731687303715884.105728', wraps, '1' + '0'.repeat(45)]) {
    assert.match(String(parseUnits(bad, 6)), /too large/, bad)
  }
})

test('long addresses are shortened in the middle', () => {
  assert.equal(shorten('GBJO4WXY566TGGZJ7FSFQ4JGOGPHX62EX66HUY244FR232E6W7SYATK2'), 'GBJO4W…SYATK2')
})

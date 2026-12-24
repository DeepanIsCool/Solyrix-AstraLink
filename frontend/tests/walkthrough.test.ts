import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { explain } from '../lib/errors.ts'
import {
  AMOUNTS,
  BUYERS,
  CHECKS,
  CONTRACT_VERSION,
  EARLIER,
  findIdentityCall,
  findSignature,
  findSlip,
  SIGNERS,
} from '../lib/walkthrough/cases.ts'

const raw = JSON.parse(readFileSync(new URL('../lib/walkthrough/cases.json', import.meta.url), 'utf8'))

test('every choice on the slip has exactly one recorded answer', () => {
  let n = 0
  for (const to of BUYERS) {
    for (const amount of AMOUNTS) {
      for (const earlier of EARLIER) {
        for (const halted of [false, true]) {
          const slip = findSlip({ to: to.id, amount, earlier, halted })
          // Balances add up: a refused transfer moves nothing
          const moved = slip.code === 0 ? amount : 0
          assert.equal(slip.buyerHolds, moved)
          assert.equal(slip.senderHolds, 1_000_000 - earlier - moved)
          n++
        }
      }
    }
  }
  assert.equal(n, raw.slips.length)
})

test('the page lists the checks in the order the contract runs them', () => {
  assert.deepEqual(
    CHECKS.map((c) => ({ id: c.id, code: c.code })),
    raw.checks
  )
})

test('every code a slip can return belongs to one check', () => {
  for (const code of new Set<number>(raw.slips.map((s: { code: number }) => s.code))) {
    if (code === 0) continue
    assert.equal(CHECKS.filter((c) => c.code === code).length, 1, String(code))
  }
})

test('each buyer is stopped by a different check, or passes', () => {
  const codes = BUYERS.map((b) => findSlip({ to: b.id, amount: 1_000, earlier: 0, halted: false }).code)
  assert.equal(codes.filter((c) => c === 0).length, 2)
  assert.equal(new Set(codes).size, codes.length - 1)
})

test('every signature and every identity call has an answer', () => {
  for (const state of ['pending', 'executed', 'expired'] as const) {
    for (const signer of SIGNERS) assert.ok(findSignature(state, signer.id))
  }
  for (const revoked of [false, true]) {
    for (const wallet of ['a', 'b'] as const) {
      for (const person of [1, 2] as const) assert.ok(findIdentityCall({ revoked, wallet, person }))
    }
  }
})

test('every error in the records is explained in a sentence', () => {
  const codes = [...raw.slips, ...raw.governors, ...raw.identity].map((c: { code: number }) => c.code)
  for (const code of new Set<number>(codes)) {
    if (code !== 0) assert.match(explain(code)!, /^[A-Z].*\.$/, String(code))
  }
})

test('every error the contracts can return is explained', () => {
  for (const file of ['rwa-token/src/errors.rs', 'identity-sbt/src/lib.rs']) {
    const source = readFileSync(new URL(`../../contracts/${file}`, import.meta.url), 'utf8')
    const codes = [...source.matchAll(/^\s+\w+ = (\d{4}),/gm)].map((m) => Number(m[1]))
    assert.ok(codes.length > 3)
    for (const code of codes) assert.ok(explain(code), `${file} ${code}`)
  }
})

test('the records come from the version this site is written for', () => {
  assert.equal(CONTRACT_VERSION, 2)
})

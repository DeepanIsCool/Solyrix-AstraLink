'use client'

import { useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { Choice } from '@/components/Choice'
import { Stamp } from '@/components/Stamp'
import { REPOSITORY } from '@/lib/deployment'
import { explain } from '@/lib/errors'
import { chosenAt, useEarlyChoice } from '@/lib/useEarlyChoice'
import { AMOUNTS, BUYERS, CHECKS, EARLIER, findSlip, type BuyerId, type SlipChoice } from '@/lib/walkthrough/cases'

const number = new Intl.NumberFormat('en-US')

/** Shown on arrival, so the page answers something before the first click */
const FIRST: SlipChoice = { to: 'uae', amount: 1_000, earlier: 0, halted: false }

export function TransferSlip() {
  const [choice, setChoice] = useState(FIRST)
  /** The slip the stamps belong to, or null after a change. `run` restarts the stamping. */
  const [presented, setPresented] = useState<{ slip: SlipChoice; run: number } | null>({ slip: FIRST, run: 0 })
  const runs = useRef(0)
  const answer = useRef<HTMLDivElement>(null)

  const change = (part: Partial<SlipChoice>) => {
    setChoice((now) => ({ ...now, ...part }))
    setPresented(null)
  }

  const present = () => {
    // The second button is inside the answer and goes away when it is pressed
    const focusGoesAway = answer.current?.contains(document.activeElement)
    runs.current += 1
    setPresented({ slip: choice, run: runs.current })
    // On a phone the answer is below the slip. Bring it into view if it is not.
    requestAnimationFrame(() => {
      if (focusGoesAway) answer.current?.focus({ preventScroll: true })
      const top = answer.current?.getBoundingClientRect().top ?? 0
      if (top < 0 || top > window.innerHeight * 0.6) answer.current?.scrollIntoView({ block: 'start' })
    })
  }

  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
      <form
        id="slip"
        aria-label="Sample transfer slip"
        // The answer beside it starts afresh with the page, so the browser must not fill old choices back in
        autoComplete="off"
        className="engraved"
        onSubmit={(event) => {
          event.preventDefault()
          present()
        }}
      >
        <div className="grid gap-5 p-4 sm:p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-title">Transfer slip</h2>
            <p className="text-small text-quiet">Sample</p>
          </div>
          <p className="border-y border-line py-2.5 text-small">
            <span className="text-quiet">From</span> the issuer, who starts with 1,000,000 tokens
          </p>
          <Buyers value={choice.to} onChange={(to) => change({ to })} />
          <Choice
            legend="Tokens"
            value={choice.amount}
            onChange={(amount) => change({ amount })}
            options={AMOUNTS.map((value) => ({ value, label: number.format(value) }))}
          />
          <Choice
            legend="Sent by the issuer earlier today"
            value={choice.earlier}
            onChange={(earlier) => change({ earlier })}
            options={EARLIER.map((value) => ({ value, label: value ? number.format(value) : 'Nothing' }))}
          />
          <Choice
            legend="Trading"
            value={choice.halted}
            onChange={(halted) => change({ halted })}
            options={[
              { value: false, label: 'Open' },
              { value: true, label: 'Halted' },
            ]}
          />
          <Button type="submit" className="mt-1 w-full">
            Present the slip
          </Button>
        </div>
      </form>

      <div ref={answer} tabIndex={-1} className="scroll-mt-4">
        <Answer slip={presented?.slip ?? null} run={presented?.run ?? 0} />
      </div>
    </div>
  )
}

/** A list on wide screens, a menu on phones, where eight rows would push the answer away */
function Buyers({ value, onChange }: { value: BuyerId; onChange: (value: BuyerId) => void }) {
  const id = useId()
  const take = (early: BuyerId | undefined) => {
    if (early && early !== value) onChange(early)
  }
  const menu = useEarlyChoice<HTMLSelectElement>((menu) => take(menu.value as BuyerId))
  const list = useEarlyChoice<HTMLFieldSetElement>((list) => take(BUYERS[chosenAt(list)]?.id))
  return (
    <>
      <div className="sm:hidden">
        <label htmlFor={id} className="mb-1.5 block text-small text-quiet">
          To
        </label>
        <select
          ref={menu}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as BuyerId)}
          className="min-h-11 w-full border border-control bg-white px-3 text-base"
        >
          {BUYERS.map((buyer) => (
            <option key={buyer.id} value={buyer.id}>
              {buyer.label}, {buyer.note}
            </option>
          ))}
        </select>
      </div>
      <fieldset ref={list} className="hidden min-w-0 sm:block">
        <legend className="mb-1 text-small text-quiet">To</legend>
        {BUYERS.map((buyer) => (
          <label key={buyer.id} className="-mx-2 flex min-h-8 cursor-pointer items-center gap-3 px-2 hover:bg-white">
            <input
              type="radio"
              name={id}
              checked={buyer.id === value}
              onChange={() => onChange(buyer.id)}
              className="h-[1.125rem] w-[1.125rem] accent-ink"
            />
            <span>{buyer.label}</span>
            <span className="ml-auto text-right text-small text-quiet">{buyer.note}</span>
          </label>
        ))}
      </fieldset>
    </>
  )
}

/** `run` is a key on the list only. The live region has to stay in place to be read out. */
function Answer({ slip, run }: { slip: SlipChoice | null; run: number }) {
  const result = slip && findSlip(slip)
  const stop = result ? CHECKS.findIndex((check) => check.code === result.code) : -1
  const passed = result?.code === 0

  return (
    <>
      <div aria-live="polite" className="min-h-[7.5rem]">
        {!result || !slip ? (
          <>
            <h2 className="text-section">The slip has changed</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
              <p>Present it to see what the contract answered.</p>
              {/* On a laptop the form's own button can be below the fold */}
              <Button type="submit" form="slip" quiet className="hidden lg:block">
                Present the slip
              </Button>
            </div>
          </>
        ) : passed ? (
          <>
            <h2 className="text-section">Passed all {CHECKS.length} checks</h2>
            <p className="mt-2 max-w-text">
              {number.format(slip.amount)} tokens moved. The buyer now holds {number.format(result.buyerHolds)} and the
              issuer {number.format(result.senderHolds)}.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-section">
              Returned at check {stop + 1} of {CHECKS.length}
            </h2>
            <p className="mt-2 max-w-text">
              Error {result.code}. {explain(result.code)} No tokens moved.
            </p>
          </>
        )}
      </div>
      <ol key={run} aria-label="The checks, in the order the contract runs them" className="mt-3 border-t border-control">
        {CHECKS.map((check, i) => {
          const returned = i === stop
          const reached = Boolean(result) && (passed || i <= stop)
          return (
            <li
              key={check.id}
              className="grid min-h-11 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2 border-b border-line py-1.5"
            >
              <span className="text-small text-quiet">{i + 1}</span>
              <span className={returned ? 'font-semibold' : reached || !result ? '' : 'text-quiet'}>{check.label}</span>
              <span className="relative text-right">
                {returned ? (
                  <Stamp tone="cancel" large run={run > 0} order={i}>
                    Returned
                  </Stamp>
                ) : reached ? (
                  <Stamp tone="stamp" run={run > 0} order={i}>
                    Passed
                  </Stamp>
                ) : (
                  <span className="text-small text-quiet">{result ? 'Not reached' : ''}</span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-4 text-small text-quiet">
        No choice on this slip fails check 8 or 11: the holding period is set to 0, and the issuer always has enough. Both
        have their own tests. The checks are in{' '}
        <a className="link" href={`${REPOSITORY}/blob/main/contracts/rwa-token/src/compliance.rs`}>
          compliance.rs
        </a>
        .
      </p>
    </>
  )
}

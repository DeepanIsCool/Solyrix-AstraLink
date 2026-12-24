'use client'

import { useId } from 'react'
import { chosenAt, useEarlyChoice } from '@/lib/useEarlyChoice'

export interface Option<T> {
  value: T
  label: string
}

const BOX = [
  'flex min-h-11 cursor-pointer items-center border border-control bg-white px-3.5 text-small hover:border-ink',
  'has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-sheet',
  'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-stamp',
  // High contrast mode replaces the colours above, so the chosen answer takes the system's own
  'forced-colors:has-[:checked]:forced-color-adjust-none forced-colors:has-[:checked]:bg-[color:Highlight] forced-colors:has-[:checked]:text-[color:HighlightText]',
  'forced-colors:has-[:focus-visible]:outline-[color:CanvasText]',
].join(' ')

/** A question with a few short answers side by side. Arrow keys move between them. */
export function Choice<T extends string | number | boolean>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string
  options: ReadonlyArray<Option<T>>
  value: T
  onChange: (value: T) => void
}) {
  const name = useId()
  const group = useEarlyChoice<HTMLFieldSetElement>((group) => {
    const chosen = options[chosenAt(group)]
    if (chosen && chosen.value !== value) onChange(chosen.value)
  })
  return (
    <fieldset ref={group} className="min-w-0">
      <legend className="mb-1.5 text-small text-quiet">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={String(option.value)} className={BOX}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

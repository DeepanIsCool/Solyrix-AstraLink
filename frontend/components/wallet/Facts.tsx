import type { ReactNode } from 'react'

/** Terms and values, one pair a row */
export function Facts({ rows }: { rows: ReadonlyArray<readonly [term: string, value: ReactNode]> }) {
  return (
    <dl className="border-t border-control">
      {rows.map(([term, value]) => (
        <div key={term} className="flex min-h-11 items-center justify-between gap-6 border-b border-line py-1.5">
          <dt className="text-quiet">{term}</dt>
          <dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

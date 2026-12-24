import type { CSSProperties } from 'react'

const TILTS = [-3, 2, -1.5, 3, -2.5, 1.5, -2, 2.5, -1, 3, -3]

/** A rubber stamp. With `run`, it lands in turn: `order` 0 first. */
export function Stamp({
  children,
  tone,
  large = false,
  run = false,
  order = 0,
}: {
  children: string
  tone: 'stamp' | 'cancel'
  large?: boolean
  run?: boolean
  order?: number
}) {
  const style = {
    '--order': order,
    '--tilt': `${large ? -6 : TILTS[order % TILTS.length]}deg`,
  } as CSSProperties
  return (
    <span
      style={style}
      className={`stamp ${tone === 'stamp' ? 'text-stamp' : 'text-cancel'} ${large ? 'stamp-large' : ''} ${run ? 'stamp-run' : ''}`}
    >
      {children}
    </span>
  )
}

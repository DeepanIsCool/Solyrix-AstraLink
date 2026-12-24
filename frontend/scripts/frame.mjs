// Draws the engraved edge of the transfer slip: four waves crossing in a band, as on a
// share certificate. Used once as a CSS border image. Run: node scripts/frame.mjs
import { writeFileSync } from 'node:fs'

const BAND = 14
const EDGE = 28 // two waves of 14 along each side, so the pattern meets at the corners
const SIZE = BAND * 2 + EDGE
const round = (n) => Math.round(n * 100) / 100

/** One wave along the top edge, as short straight steps */
function wave(phase) {
  const points = []
  for (let x = BAND; x <= BAND + EDGE; x += 1) {
    points.push(`${x} ${round(BAND / 2 + 4 * Math.sin((2 * Math.PI * (x - BAND)) / BAND + phase))}`)
  }
  return `M${points.join('L')}`
}

const edge = [0, 0.5, 1, 1.5].map((turn) => wave(turn * Math.PI)).join('')
const rules = `M${BAND} 1H${BAND + EDGE}M${BAND} ${BAND - 1}H${BAND + EDGE}`
const c = BAND / 2
const corner = `<path d="M${BAND} 1H1V${BAND}M${BAND} ${BAND - 1}H${BAND - 1}V${BAND}"/><circle cx="${c}" cy="${c}" r="4"/><circle cx="${c}" cy="${c}" r="2"/>`
const sides = [0, 90, 180, 270]
  .map((turn) => `<g transform="rotate(${turn} ${SIZE / 2} ${SIZE / 2})"><path d="${rules}${edge}"/>${corner}</g>`)
  .join('')

writeFileSync(
  new URL('../public/frame.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" fill="none" stroke="#0E3B32" stroke-width=".7">${sides}</svg>\n`
)

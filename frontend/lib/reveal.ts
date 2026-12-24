/** On a phone an answer can be below the screen. Scroll just far enough to show it. */
export function reveal(element: HTMLElement | null) {
  requestAnimationFrame(() => element?.scrollIntoView({ block: 'nearest' }))
}

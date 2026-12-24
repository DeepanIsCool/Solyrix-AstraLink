import { useEffect, useEffectEvent, useRef } from 'react'

/**
 * The page can be used before its script has loaded, and a choice made then reaches no
 * handler. `take` gets the field once, on arrival, to pass on what the field says.
 */
export function useEarlyChoice<E extends HTMLElement>(take: (field: E) => void) {
  const field = useRef<E>(null)
  const arrive = useEffectEvent(() => take(field.current!))
  useEffect(() => {
    arrive()
  }, [])
  return field
}

/** Which radio button of a group is chosen, counted from 0 */
export const chosenAt = (group: HTMLElement) =>
  [...group.querySelectorAll('input')].findIndex((input) => input.checked)

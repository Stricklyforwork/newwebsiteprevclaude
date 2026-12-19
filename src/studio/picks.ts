import { customerKey } from './dealStore'

/** Fired when a widget changes a customer pick the pricing page also shows. */
export const SAVED_EVENT = 'nwp:landing-saved'
/** Saves a pricing page pick from outside the page, like a package chosen in a widget. */
export function saveLandingPick(name: string, value: unknown) {
  const key = customerKey(`landing:${name}`)
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: key }))
}
/** Reads a pricing page pick, like the chosen add-ons. */
export function readLandingPick<T>(name: string, init: T): T {
  const key = customerKey(`landing:${name}`)
  try {
    const raw = key ? localStorage.getItem(key) : null
    return raw !== null ? (JSON.parse(raw) as T) : init
  } catch {
    return init
  }
}
